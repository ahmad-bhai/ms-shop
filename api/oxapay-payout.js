// api/oxapay-payout.js
import { adminDb, verifyUser } from "./_lib/auth.js";

export default async function handler(req, res) {
  if (req.method !== "POST") return res.status(405).end();
  try {
    const decoded = await verifyUser(req);
    const amount = Number(req.body?.amount);
    const address = String(req.body?.address || "").trim();
    if (!amount || amount <= 0 || !address) return res.status(400).json({ ok: false, error: "Invalid withdrawal input" });

    const wdRef = adminDb.collection("withdrawals").doc();
    await adminDb.runTransaction(async (tx) => {
      const uRef = adminDb.doc(`users/${decoded.uid}`);
      const uSnap = await tx.get(uRef);
      const bal = Number(uSnap.data()?.balance ?? 0);
      if (bal < amount) throw new Error("Insufficient balance");
      tx.update(uRef, { balance: bal - amount });
      tx.set(wdRef, { uid: decoded.uid, email: decoded.email || "", amount, address, status: "pending", createdAt: Date.now() });
    });

    res.status(200).json({ ok: true, id: wdRef.id, status: "pending" });
  } catch (e) {
    res.status(400).json({ ok: false, error: e.message });
  }
}
