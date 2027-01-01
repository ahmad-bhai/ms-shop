// api/oxapay-create.js
import { verifyUser } from "./_lib/auth.js";

export default async function handler(req, res) {
  if (req.method !== "POST") return res.status(405).end();
  try {
    const decoded = await verifyUser(req);
    const amount = Number(req.body?.amount);
    if (!amount || amount <= 0) return res.status(400).json({ ok: false, error: "Invalid amount" });

    const r = await fetch("https://api.oxapay.com/merchants/request", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        merchant: process.env.OXAPAY_MERCHANT_API_KEY,
        amount,
        currency: "USD",
        lifeTime: 30,
        callbackUrl: `https://${req.headers.host}/api/oxapay-webhook`,
        orderId: `${decoded.uid}:${Date.now()}`,
        email: decoded.email || "",
      }),
    });
    const data = await r.json();
    if (!data.payLink) return res.status(400).json({ ok: false, error: data.message || "OxaPay error" });
    res.status(200).json({ ok: true, paymentUrl: data.payLink, trackId: data.trackId });
  } catch (e) {
    res.status(400).json({ ok: false, error: e.message });
  }
}
