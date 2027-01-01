import { adminDb, verifyUser } from "./_lib/auth.js";

export default async function handler(req, res) {
  if (req.method !== "POST") return res.status(405).end();
  try {
    const decoded = await verifyUser(req);
    const { orderId, keys = {} } = req.body || {};

    const orderRef = adminDb.doc(`orders/${orderId}`);
    const orderSnap = await orderRef.get();
    if (!orderSnap.exists || orderSnap.data().uid !== decoded.uid) {
      return res.status(403).json({ ok: false, error: "Invalid order" });
    }
    const order = orderSnap.data();
    if (order.status !== "active" || order.expiresAt <= Date.now()) {
      return res.status(400).json({ ok: false, error: "Order expired or inactive" });
    }

    const secSnap = await adminDb.doc("settings/secrets").get();
    const sec = secSnap.data() || {};

    const results = [];

    // 1. Quotex Script (20 digits)
    if (keys.quotex) {
      if (!/^\d{20}$/.test(keys.quotex)) throw new Error("Quotex key must be 20 digits");
      const r = await fetch("https://magic-scripts-online.vercel.app/api/a?action=add", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          token: sec.quotexToken || process.env.QUOTEX_API_TOKEN || "",
          Referer: "https://magic-scripts-official.vercel.app/admin",
        },
        body: JSON.stringify({
          admin_note: decoded.email || "ms-shop",
          id: keys.quotex,
          name: "",
          trader_id: "",
          email: "",
          logo: "",
          flag: "pk",
          date: new Date().toLocaleDateString("en-GB"),
          expiry_time: order.expiresAt,
          status: "active",
          permissions: { android: true, pc: true, win: true, lb: true, p: true, t: true, ana: true, fr: true },
        }),
      });
      await orderRef.collection("scripts").add({ type: "Quotex Script", key: keys.quotex, httpStatus: r.status, createdAt: Date.now() });
      results.push({ type: "quotex", status: r.status });
    }

    // 2. Android, iPhone Feedbacks & Mails (20 digits — NO permissions enabled)
    if (keys.feedback) {
      if (!/^\d{20}$/.test(keys.feedback)) throw new Error("Feedback key must be 20 digits");
      const r = await fetch("https://magic-scripts-online.vercel.app/api/a?action=add", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          token: sec.quotexToken || process.env.QUOTEX_API_TOKEN || "",
          Referer: "https://magic-scripts-official.vercel.app/admin",
        },
        body: JSON.stringify({
          admin_note: decoded.email || "ms-shop",
          id: keys.feedback,
          name: "",
          trader_id: "",
          email: "",
          logo: "",
          flag: "pk",
          date: new Date().toLocaleDateString("en-GB"),
          expiry_time: order.expiresAt,
          status: "active",
          permissions: { android: false, pc: false, win: false, lb: false, p: false, t: false, ana: false, fr: false },
        }),
      });
      await orderRef.collection("scripts").add({ type: "Android/iPhone Feedbacks & Mails", key: keys.feedback, httpStatus: r.status, createdAt: Date.now() });
      results.push({ type: "feedback", status: r.status });
    }

    // 3. Auto Feedbacks (9-13 digits)
    if (keys.autoFeedback) {
      if (!/^\d{9,13}$/.test(keys.autoFeedback)) throw new Error("Auto Feedback key must be 9-13 digits");
      const r = await fetch("https://magic-scripts-f.vercel.app/api/a", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-admin-password": sec.autoFeedbackPassword || process.env.AUTO_FEEDBACK_PASSWORD || "",
        },
        body: JSON.stringify({
          key: keys.autoFeedback,
          expiry_time: order.expiresAt,
          status: "active",
        }),
      });
      await orderRef.collection("scripts").add({ type: "Auto Feedbacks", key: keys.autoFeedback, httpStatus: r.status, createdAt: Date.now() });
      results.push({ type: "autoFeedback", status: r.status });
    }

    res.status(200).json({ ok: true, results });
  } catch (e) {
    res.status(400).json({ ok: false, error: e.message });
  }
}
