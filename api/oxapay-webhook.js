// api/oxapay-webhook.js
import crypto from "node:crypto";
import { adminDb } from "./_lib/auth.js";

export default async function handler(req, res) {
  if (req.method !== "POST") return res.status(405).end();
  const rawBody = JSON.stringify(req.body || {});
  const hmac = crypto.createHmac("sha512", process.env.OXAPAY_MERCHANT_API_KEY || "").update(rawBody).digest("hex");
  if (req.headers.hmac !== hmac) return res.status(401).send("Invalid signature");

  const { status, orderId, amount, trackId } = req.body || {};
  if (status !== "Paid" || !orderId || !trackId) return res.status(200).send("ignored");

  const uid = String(orderId).split(":")[0];
  const txRef = adminDb.doc(`deposits/${trackId}`);

  await adminDb.runTransaction(async (tx) => {
    const existing = await tx.get(txRef);
    if (existing.exists) return;
    const userRef = adminDb.doc(`users/${uid}`);
    const uSnap = await tx.get(userRef);
    const prev = Number(uSnap.data()?.balance ?? 0);
    tx.set(txRef, { uid, amount: Number(amount), status: "Paid", createdAt: Date.now() });
    tx.set(userRef, { balance: prev + Number(amount) }, { merge: true });
  });

  res.status(200).send("OK");
}
