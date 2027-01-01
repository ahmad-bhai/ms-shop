import { initializeApp } from "https://www.gstatic.com/firebasejs/11.0.2/firebase-app.js";
import {
  getAuth, createUserWithEmailAndPassword, signInWithEmailAndPassword, signOut, onAuthStateChanged
} from "https://www.gstatic.com/firebasejs/11.0.2/firebase-auth.js";
import {
  getFirestore, doc, getDoc, setDoc, collection, getDocs, query, where, addDoc, updateDoc, deleteDoc
} from "https://www.gstatic.com/firebasejs/11.0.2/firebase-firestore.js";
import { sendEmailJsTemplate, generateOtpCode, MAIL_TEMPLATES } from "/mail.js";

const firebaseConfig = {
  apiKey: "AIzaSyD22BMsS3VYyTsRyrAjCuw2icHXdswRy-M",
  authDomain: "ms-shop-3d279.firebaseapp.com",
  projectId: "ms-shop-3d279",
  storageBucket: "ms-shop-3d279.firebasestorage.app",
  messagingSenderId: "615221283335",
  appId: "1:615221283335:web:81fb58203ddb04923038a2",
  measurementId: "G-BV25RY1FR3"
};

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);

let currentUser = null;
let pendingOtp = null;
let pendingResetOtp = null;
let catalog = { plans: [], products: [] };
let userOrders = [];

const toast = (msg) => {
  const el = document.getElementById("toast");
  el.textContent = msg;
  el.style.display = "block";
  setTimeout(() => { el.style.display = "none"; }, 3000);
};

// Drawer
const drawer = document.getElementById("drawer");
const backdrop = document.getElementById("backdrop");
document.getElementById("drawerToggle").onclick = () => { drawer.classList.add("open"); backdrop.classList.add("open"); };
document.getElementById("drawerClose").onclick = backdrop.onclick = () => { drawer.classList.remove("open"); backdrop.classList.remove("open"); };

document.querySelectorAll(".nav-btn[data-tab]").forEach((btn) => {
  btn.onclick = () => {
    document.querySelectorAll(".nav-btn").forEach((b) => b.classList.remove("active"));
    btn.classList.add("active");
    document.querySelectorAll("[id^='tab-']").forEach((t) => t.classList.add("hidden"));
    document.getElementById(`tab-${btn.dataset.tab}`).classList.remove("hidden");
    drawer.classList.remove("open"); backdrop.classList.remove("open");
    if (btn.dataset.tab === "keys") renderScriptsManager();
  };
});

// Auth toggles
const showBox = (id) => ["signInForm", "signUpForm", "forgotForm"].forEach((x) => document.getElementById(x).classList.toggle("hidden", x !== id));
document.getElementById("showSignIn").onclick = () => showBox("signInForm");
document.getElementById("showSignUp").onclick = () => showBox("signUpForm");
document.getElementById("showForgot").onclick = () => showBox("forgotForm");

const sendOtp = async (email, purpose) => {
  const code = generateOtpCode();
  const payload = { code, email, expiresAt: Date.now() + 10 * 60 * 1000 };
  if (purpose === "signup") pendingOtp = payload;
  else pendingResetOtp = payload;
  await sendEmailJsTemplate(purpose === "signup" ? MAIL_TEMPLATES.OTP : MAIL_TEMPLATES.RESET, {
    to_email: email,
    otp_code: code,
  });
  toast("OTP sent to email");
};

document.getElementById("sendOtpBtn").onclick = async () => {
  const email = document.getElementById("regEmail").value.trim();
  const pass = document.getElementById("regPass").value;
  if (!email || pass.length < 6) return toast("Enter valid email & 6+ char password");
  await sendOtp(email, "signup");
  document.getElementById("otpBox").classList.remove("hidden");
};
document.getElementById("resendOtpBtn").onclick = () => sendOtp(document.getElementById("regEmail").value.trim(), "signup");

document.getElementById("verifyOtpBtn").onclick = async () => {
  const code = document.getElementById("otpInput").value.trim();
  if (!pendingOtp || Date.now() > pendingOtp.expiresAt || code !== pendingOtp.code) return toast("Invalid or expired OTP");
  const cred = await createUserWithEmailAndPassword(auth, document.getElementById("regEmail").value.trim(), document.getElementById("regPass").value);
  await setDoc(doc(db, "users", cred.user.uid), { email: cred.user.email, balance: 0, createdAt: Date.now() }, { merge: true });
  toast("Account verified & created");
};

document.getElementById("loginBtn").onclick = async () => {
  try {
    await signInWithEmailAndPassword(auth, document.getElementById("loginEmail").value.trim(), document.getElementById("loginPass").value);
  } catch (e) { toast(e.message); }
};

document.getElementById("sendResetBtn").onclick = async () => {
  const email = document.getElementById("forgotEmail").value.trim();
  await sendOtp(email, "reset");
  document.getElementById("resetConfirm").classList.remove("hidden");
};
document.getElementById("resendResetBtn").onclick = () => sendOtp(document.getElementById("forgotEmail").value.trim(), "reset");

document.getElementById("confirmResetBtn").onclick = async () => {
  const code = document.getElementById("resetOtpInput").value.trim();
  const newPassword = document.getElementById("newPassInput").value;
  if (!pendingResetOtp || code !== pendingResetOtp.code) return toast("Invalid reset OTP");
  const res = await fetch("/api/admin", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ action: "resetUserPassword", email: pendingResetOtp.email, newPassword })
  });
  const data = await res.json();
  toast(data.ok ? "Password updated, please sign in" : (data.error || "Failed"));
};

document.getElementById("logoutBtn").onclick = () => signOut(auth);

onAuthStateChanged(auth, async (user) => {
  currentUser = user;
  document.getElementById("authSection").classList.toggle("hidden", !!user);
  document.getElementById("appSection").classList.toggle("hidden", !user);
  if (user) await refreshAll();
});

async function refreshAll() {
  const cfgRes = await fetch("/api/config");
  catalog = await cfgRes.json();

  const uSnap = await getDoc(doc(db, "users", currentUser.uid));
  const balance = Number(uSnap.data()?.balance ?? 0);
  document.getElementById("walletBadge").textContent = `Balance: $${balance.toFixed(2)}`;
  document.getElementById("statBalance").textContent = `$${balance.toFixed(2)}`;

  const ordSnap = await getDocs(query(collection(db, "orders"), where("uid", "==", currentUser.uid)));
  userOrders = ordSnap.docs.map((d) => ({ id: d.id, ...d.data() }));
  const active = userOrders.find((o) => o.status === "active" && o.expiresAt > Date.now());
  document.getElementById("activePlanBanner").textContent = active
    ? `Your ${active.title} is active until ${new Date(active.expiresAt).toLocaleString()}`
    : "No active plan.";
  document.getElementById("statOrders").textContent = String(userOrders.length);

  renderPricingAndProducts();
  renderStats();
  renderSupport();
}

function renderPricingAndProducts() {
  const pEl = document.getElementById("pricingList");
  const bEl = document.getElementById("productsList");
  pEl.innerHTML = "";
  bEl.innerHTML = "";

  const items = [...(catalog.plans || []), ...(catalog.products || [])];
  if (!items.length) {
    pEl.innerHTML = "<div class='card'>No pricing configured yet (Default 0).</div>";
    bEl.innerHTML = "<div class='card'>No products available yet.</div>";
    return;
  }

  for (const item of items) {
    const price = Number(item.price ?? 0);
    pEl.innerHTML += `<div class="card"><h3>${item.name}</h3><p>$${price.toFixed(2)} / ${item.days || 30} days</p></div>`;
    bEl.innerHTML += `
      <div class="card">
        <h3>${item.name}</h3>
        <p>Price: $${price.toFixed(2)} • Duration: ${item.days || 30} days</p>
        <button class="btn btn-primary" onclick="window.__msBuy('${item.id}')">Buy Now</button>
      </div>`;
  }
}

window.__msBuy = async (itemId) => {
  const idToken = await currentUser.getIdToken();
  const res = await fetch("/api/purchase", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${idToken}` },
    body: JSON.stringify({ itemId })
  });
  const data = await res.json();
  if (!data.ok) return toast(data.error || "Purchase failed");

  const box = document.getElementById("receiptBox");
  box.classList.remove("hidden");
  box.innerHTML = `
    <h3>Receipt #${data.orderId}</h3>
    <p>Item: <strong>${data.title}</strong> • Paid: $${Number(data.amount).toFixed(2)}</p>
    <p>Expires: ${new Date(data.expiresAt).toLocaleString()}</p>
    <a class="btn btn-primary" href="https://magic-scripts-online.vercel.app/" target="_blank">Confirm & Open Unlock Page</a>
  `;
  toast("Purchase complete");
  await refreshAll();
};

// Deposit (OxaPay)
document.getElementById("createDepositBtn").onclick = async () => {
  const amount = Number(document.getElementById("depAmount").value);
  const idToken = await currentUser.getIdToken();
  const res = await fetch("/api/oxapay-create", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${idToken}` },
    body: JSON.stringify({ amount })
  });
  const data = await res.json();
  if (!data.ok) return toast(data.error || "Deposit failed");
  document.getElementById("depositLinkBox").innerHTML = `<a class="btn btn-primary" href="${data.paymentUrl}" target="_blank">Pay $${amount} on OxaPay</a>`;
};

// Withdrawal
document.getElementById("requestWithdrawBtn").onclick = async () => {
  const amount = Number(document.getElementById("wdAmount").value);
  const address = document.getElementById("wdAddress").value.trim();
  const idToken = await currentUser.getIdToken();
  const res = await fetch("/api/oxapay-payout", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${idToken}` },
    body: JSON.stringify({ amount, address })
  });
  const data = await res.json();
  toast(data.ok ? "Withdrawal submitted" : (data.error || "Failed"));
  await refreshAll();
};

// Keys & Scripts Manager
async function renderScriptsManager() {
  const sel = document.getElementById("orderSelect");
  sel.innerHTML = userOrders.map((o) => `<option value="${o.id}">${o.title} (${o.status})</option>`).join("");
  const list = document.getElementById("myScriptsList");
  list.innerHTML = "";
  let totalScripts = 0;

  for (const order of userOrders) {
    const sSnap = await getDocs(collection(db, "orders", order.id, "scripts"));
    totalScripts += sSnap.size;
    sSnap.forEach((d) => {
      const sc = d.data();
      list.innerHTML += `
        <div class="card">
          <strong>${sc.type}</strong> — Key: <code>${sc.key}</code>
          <button class="btn" onclick="window.__msEditScript('${order.id}','${d.id}','${sc.key}')">Edit</button>
          <button class="btn" onclick="window.__msRemoveScript('${order.id}','${d.id}')">Remove</button>
        </div>`;
    });
  }
  document.getElementById("statScripts").textContent = String(totalScripts);
}

document.getElementById("addKeysBtn").onclick = async () => {
  const orderId = document.getElementById("orderSelect").value;
  const keys = {
    quotex: document.getElementById("keyQuotex").value.trim(),
    feedback: document.getElementById("keyFeedback").value.trim(),
    autoFeedback: document.getElementById("keyAuto").value.trim(),
  };
  const idToken = await currentUser.getIdToken();
  const res = await fetch("/api/activate-keys", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${idToken}` },
    body: JSON.stringify({ orderId, keys })
  });
  const data = await res.json();
  toast(data.ok ? "Scripts activated" : (data.error || "Activation failed"));
  await refreshAll();
  await renderScriptsManager();
};

window.__msEditScript = async (orderId, scriptId, oldKey) => {
  const key = prompt("New key:", oldKey);
  if (!key) return;
  await updateDoc(doc(db, "orders", orderId, "scripts", scriptId), { key });
  toast("Updated");
  await renderScriptsManager();
};

window.__msRemoveScript = async (orderId, scriptId) => {
  await deleteDoc(doc(db, "orders", orderId, "scripts", scriptId));
  toast("Removed");
  await renderScriptsManager();
};

// Support
document.getElementById("sendSupportBtn").onclick = async () => {
  const subject = document.getElementById("supSubject").value.trim();
  const message = document.getElementById("supMsg").value.trim();
  if (!subject || !message) return;
  await addDoc(collection(db, "tickets"), { uid: currentUser.uid, email: currentUser.email, subject, message, createdAt: Date.now() });
  toast("Ticket sent");
  renderSupport();
};

async function renderSupport() {
  const snap = await getDocs(query(collection(db, "tickets"), where("uid", "==", currentUser.uid)));
  document.getElementById("supList").innerHTML = snap.docs.map((d) => `<div class="card"><strong>${d.data().subject}</strong><p>${d.data().message}</p></div>`).join("");
}

function renderStats() {
  document.getElementById("statsJson").textContent = JSON.stringify({
    ordersCount: userOrders.length,
    orders: userOrders.map((o) => ({ id: o.id, title: o.title, status: o.status, expiresAt: o.expiresAt }))
  }, null, 2);
}
