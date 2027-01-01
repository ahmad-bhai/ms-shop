import crypto from "node:crypto";
import { adminAuth, adminDb } from "./_lib/auth.js";

function hashPass(pass) {
  return crypto.createHash("sha256").update(pass).digest("hex");
}

async function ensureAdminAuthDoc() {
  const ref = adminDb.doc("settings/adminAuth");
  const snap = await ref.get();
  if (!snap.exists) {
    const initial = process.env.INITIAL_ADMIN_PASSWORD || "Ahmad Bhai00";
    await ref.set({ passwordHash: hashPass(initial), updatedAt: Date.now() });
    return { passwordHash: hashPass(initial) };
  }
  return snap.data();
}

export default async function handler(req, res) {
  if (req.method !== "POST") return res.status(405).end();
  const { action, password, newPassword, email, catalog, secrets, withdrawalId, approve } = req.body || {};

  if (action === "resetUserPassword") {
    if (!email || !newPassword || newPassword.length < 6) return res.status(400).json({ ok: false, error: "Invalid data" });
    const user = await adminAuth.getUserByEmail(email);
    await adminAuth.updateUser(user.uid, { password: newPassword });
    return res.status(200).json({ ok: true });
  }

  const authDoc = await ensureAdminAuthDoc();
  if (!password || hashPass(password) !== authDoc.passwordHash) {
    return res.status(401).json({ ok: false, error: "Invalid admin password" });
  }

  if (action === "login") return res.status(200).json({ ok: true });

  if (action === "changePassword") {
    if (!newPassword || newPassword.length < 6) return res.status(400).json({ ok: false, error: "Weak password" });
    await adminDb.doc("settings/adminAuth").set({ passwordHash: hashPass(newPassword), updatedAt: Date.now() });
    return res.status(200).json({ ok: true });
  }

  if (action === "saveCatalog") {
    await adminDb.doc("settings/catalog").set(catalog || { plans: [], products: [] }, { merge: true });
    return res.status(200).json({ ok: true });
  }

  if (action === "saveSecrets") {
    await adminDb.doc("settings/secrets").set(secrets || {}, { merge: true });
    return res.status(200).json({ ok: true });
  }

  if (action === "resolveWithdrawal") {
    const ref = adminDb.doc(`withdrawals/${withdrawalId}`);
    const snap = await ref.get();
    if (!snap.exists) return res.status(404).json({ ok: false, error: "Not found" });
    const wd = snap.data();
    if (!approve) {
      await adminDb.runTransaction(async (tx) => {
        const uRef = adminDb.doc(`users/${wd.uid}`);
        const uSnap = await tx.get(uRef);
        tx.update(uRef, { balance: Number(uSnap.data()?.balance ?? 0) + Number(wd.amount) });
        tx.update(ref, { status: "rejected" });
      });
      return res.status(200).json({ ok: true, status: "rejected" });
    }
    await ref.update({ status: "approved", approvedAt: Date.now() });
    return res.status(200).json({ ok: true, status: "approved" });
  }

  res.status(400).json({ ok: false, error: "Unknown action" });
}
