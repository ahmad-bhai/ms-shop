import { adminDb } from "./_lib/auth.js";

export default async function handler(req, res) {
  const now = Date.now();
  const twoDaysMs = 2 * 86400 * 1000;
  const snap = await adminDb.collection("orders").where("status", "==", "active").get();

  let warned = 0;
  let expired = 0;

  for (const docSnap of snap.docs) {
    const o = docSnap.data();
    if (o.expiresAt <= now) {
      await docSnap.ref.update({ status: "expired", disabledAt: now });
      expired++;
    } else if (!o.reminded2d && o.expiresAt - now <= twoDaysMs) {
      // Send via EmailJS server-side or Telegram webhook
      if (process.env.EXPIRY_WEBHOOK_URL) {
        await fetch(process.env.EXPIRY_WEBHOOK_URL, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email: o.email, title: o.title, expiresAt: o.expiresAt }),
        });
      }
      await docSnap.ref.update({ reminded2d: true });
      warned++;
    }
  }

  res.status(200).json({ ok: true, warned, expired });
}
