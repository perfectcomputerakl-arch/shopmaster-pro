// ShopMaster Pro - shared helpers for Cloudflare Pages Functions (payments).
// Server-side only. Secrets come from Cloudflare environment variables.

export const PLANS = {
  pro_monthly: { name: "PRO Monthly", label: "Monthly Pro (30 Days)", amount: 9900, days: 30 },
  pro_yearly: { name: "PRO Yearly", label: "Yearly Pro (365 Days)", amount: 99900, days: 365 },
};

export function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
  });
}

export const missingEnv = (env, names) => names.filter((n) => !env[n]);

const base = (env) => String(env.SUPABASE_URL).replace(/\/$/, "");

// Works with both legacy JWT service_role keys (eyJ...) and new sb_secret_ keys.
export function sbHeaders(env, extra = {}) {
  const key = env.SUPABASE_SERVICE_ROLE_KEY;
  const h = { apikey: key, "Content-Type": "application/json", ...extra };
  if (key.startsWith("eyJ")) h.Authorization = `Bearer ${key}`;
  return h;
}

export const sbRest = (env, path) => `${base(env)}/rest/v1/${path}`;

// Returns the logged-in Supabase user, or null.
export async function getUser(env, request) {
  const auth = request.headers.get("Authorization") || "";
  if (!auth.startsWith("Bearer ")) return null;
  const r = await fetch(`${base(env)}/auth/v1/user`, {
    headers: { apikey: env.SUPABASE_SERVICE_ROLE_KEY, Authorization: auth },
  });
  if (!r.ok) return null;
  const u = await r.json().catch(() => null);
  return u?.id ? u : null;
}

export async function hmacHex(secret, message) {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]
  );
  const sig = await crypto.subtle.sign("HMAC", key, enc.encode(message));
  return Array.from(new Uint8Array(sig)).map((b) => b.toString(16).padStart(2, "0")).join("");
}

export function safeEqual(a, b) {
  a = String(a || ""); b = String(b || "");
  if (a.length !== b.length) return false;
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}

export async function razorpay(env, path, init = {}) {
  const cred = btoa(`${env.RAZORPAY_KEY_ID}:${env.RAZORPAY_KEY_SECRET}`);
  const r = await fetch(`https://api.razorpay.com/v1/${path}`, {
    ...init,
    headers: { Authorization: `Basic ${cred}`, "Content-Type": "application/json", ...(init.headers || {}) },
  });
  const body = await r.json().catch(() => ({}));
  return { ok: r.ok, status: r.status, body };
}

// Activates PRO for a verified payment. Safe to call from verify-payment AND the webhook
// at the same time: the transaction row is "claimed" first, so days are added only once.
export async function activatePro(env, tx, paymentId) {
  const plan = PLANS[tx.plan_key];
  if (!plan) return { ok: false, error: "Invalid subscription plan." };

  const now = new Date();
  const nowISO = now.toISOString();

  // 1. Claim the transaction (created/failed -> paid). Only one caller can win.
  const claimRes = await fetch(
    sbRest(env, `payment_transactions?id=eq.${tx.id}&status=in.(created,failed)`),
    {
      method: "PATCH",
      headers: sbHeaders(env, { Prefer: "return=representation" }),
      body: JSON.stringify({
        status: "paid",
        razorpay_payment_id: paymentId,
        razorpay_signature_verified: true,
        verified_at: nowISO,
        updated_at: nowISO,
      }),
    }
  );
  if (!claimRes.ok) return { ok: false, error: "Transaction update failed." };
  const claimed = await claimRes.json().catch(() => []);
  if (!claimed.length) return { ok: true, already: true };

  const release = () =>
    fetch(sbRest(env, `payment_transactions?id=eq.${tx.id}&status=eq.paid`), {
      method: "PATCH",
      headers: sbHeaders(env, { Prefer: "return=minimal" }),
      body: JSON.stringify({ status: "created", razorpay_signature_verified: false, verified_at: null, updated_at: new Date().toISOString() }),
    }).catch(() => {});

  // 2. Current subscription
  const subRes = await fetch(sbRest(env, `subscriptions?owner_id=eq.${tx.owner_id}&select=*`), { headers: sbHeaders(env) });
  if (!subRes.ok) { await release(); return { ok: false, error: "Subscription lookup failed." }; }
  const existing = (await subRes.json().catch(() => []))[0];

  let start = now;
  if (
    existing &&
    ["active", "trial"].includes(existing.status) &&
    ["pro", "lifetime"].includes(existing.plan) &&
    existing.expires_at &&
    new Date(existing.expires_at) > now
  ) {
    start = new Date(existing.expires_at);
  }
  const expiry = new Date(start);
  expiry.setUTCDate(expiry.getUTCDate() + plan.days);

  // 3. Activate PRO
  const up = await fetch(sbRest(env, "subscriptions?on_conflict=owner_id"), {
    method: "POST",
    headers: sbHeaders(env, { Prefer: "resolution=merge-duplicates,return=minimal" }),
    body: JSON.stringify({
      owner_id: tx.owner_id,
      plan: "pro",
      status: "active",
      starts_at: existing?.starts_at || nowISO,
      expires_at: expiry.toISOString(),
      trial_used: true,
      provider: "razorpay",
      provider_customer_id: tx.owner_id,
      provider_subscription_id: paymentId,
      updated_at: nowISO,
    }),
  });
  if (!up.ok) { await release(); return { ok: false, error: "Payment verified, but subscription activation failed." }; }

  return { ok: true, expires_at: expiry.toISOString() };
}
