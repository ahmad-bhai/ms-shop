import { adminDb, verifyUser } from "./_lib/auth.js";

export default async function handler(req, res) {
  if (req.method !== "POST") return res.status(405).end();
  try {
    const decoded = await verifyUser(req);
    const { itemId } = req.body || {};

    const cfgSnap = await adminDb.doc("settings/catalog").get();
    const all = [...(cfgSnap.data()?.plans || []), ...(cfgSnap.data()?.products || [])];
    const item = all.find((x) => x.id === itemId);
    if (!item) return res.status(404).json({ ok: false, error: "Item not found" });

    const amount = Number(item.price ?? 0);
    const days = Number(item.days ?? 30);
    const orderRef = adminDb.collection("orders").doc();
    const expiresAt = Date.now() + days * 86400 * 1000;

    await adminDb.runTransaction(async (tx) => {
      const userRef = adminDb.doc(`users/${decoded.uid}`);
      const uSnap = await tx.get(userRef);
      const balance = Number(uSnap.data()?.balance ?? 0);
      if (balance < amount) throw new Error("Insufficient wallet balance");

      tx.update(userRef, { balance: balance - amount });
      tx.set(orderRef, {
        uid: decoded.uid,
        email: decoded.email || "",
        itemId: item.id,
        title: item.name,
        amount,
        status: "active",
        expiresAt,
        reminded2d: false,
        createdAt: Date.now(),
      });
    });

    res.status(200).json({ ok: true, orderId: orderRef.id, title: item.name, amount, expiresAt });
  } catch (e) {
    res.status(400).json({ ok: false, error: e.message });
  }
}
