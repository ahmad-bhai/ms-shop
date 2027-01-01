import { adminDb } from "./_lib/auth.js";

export default async function handler(req, res) {
  const snap = await adminDb.doc("settings/catalog").get();
  const data = snap.exists ? snap.data() : {};
  res.status(200).json({
    plans: data.plans || [],
    products: data.products || [],
    defaults: { price: 0, days: 0, ...(data.defaults || {}) },
  });
}
