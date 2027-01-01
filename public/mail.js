const EMAILJS_SERVICE_ID = "service_qnjuspb";
const EMAILJS_PUBLIC_KEY = "rEse4GHQVbKgfMiIl";
const EMAILJS_ENDPOINT = "https://api.emailjs.com/api/v1.0/email/send";

export async function sendEmailJsTemplate(templateId, templateParams) {
  const res = await fetch(EMAILJS_ENDPOINT, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      service_id: EMAILJS_SERVICE_ID,
      template_id: templateId,
      user_id: EMAILJS_PUBLIC_KEY,
      template_params: templateParams,
    }),
  });
  if (!res.ok) {
    const txt = await res.text();
    throw new Error(`EmailJS failed: ${txt}`);
  }
  return true;
}

export function generateOtpCode() {
  return String(Math.floor(100000 + Math.random() * 900000));
}

// Configure these Template IDs in your EmailJS dashboard
export const MAIL_TEMPLATES = {
  OTP: "template_ms_otp",
  RESET: "template_ms_reset",
  EXPIRY_WARNING: "template_ms_expiry_2d",
};
