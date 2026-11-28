// Razorpay webhook = safety net. If the phone closes/loses internet right after paying,
// this still activates PRO. Subscribe to: payment.captured
import { PLANS, json, missingEnv, hmacHex, safeEqual, sbRest, sbHeaders, activatePro } from "./_lib/shared.js";

export async function onRequestPost({ request, env }) {
  try {
    const miss = missingEnv(env, ["RAZORPAY_WEBHOOK_SECRET", "SUPABASE_URL", "SUPABASE_SERVICE_ROLE_KEY"]);
    if (miss.length) return json({ error: "Webhook configuration missing.", missing: miss }, 500);

    const rawBody = await request.text();
    const signature = request.headers.get("X-Razorpay-Signature");
    if (!signature) return json({ error: "Missing signature." }, 400);

    const expected = await hmacHex(env.RAZORPAY_WEBHOOK_SECRET, rawBody);
    if (!safeEqual(expected, signature)) return json({ error: "Invalid webhook signature." }, 401);

    const event = JSON.parse(rawBody);
    if (event.event !== "payment.captured") return json({ success: true, ignored: true });

    const pay = event.payload?.payment?.entity;
    if (!pay?.order_id || !pay?.id) return json({ error: "Invalid payment payload." }, 400);

    const txRes = await fetch(
      sbRest(env, `payment_transactions?razorpay_order_id=eq.${encodeURIComponent(pay.order_id)}&select=*`),
      { headers: sbHeaders(env) }
    );
    if (!txRes.ok) return json({ error: "Database lookup failed." }, 500); // Razorpay retries
    const txs = await txRes.json().catch(() => []);
    if (!txs.length) return json({ success: true, ignored: true, reason: "unknown order" });
    const tx = txs[0];

    if (tx.status === "paid") return json({ success: true, duplicate: true });

    const plan = PLANS[tx.plan_key];
    if (!plan || pay.amount !== tx.amount_paise || pay.amount !== plan.amount || pay.currency !== "INR" || pay.status !== "captured") {
      return json({ error: "Payment mismatch." }, 400);
    }

    const result = await activatePro(env, tx, pay.id);
    if (!result.ok) return json({ error: result.error }, 500); // Razorpay retries

    return json({ success: true, payment_status: "paid", expires_at: result.expires_at, already: !!result.already });
  } catch (e) {
    return json({ error: e.message || "Webhook processing failed." }, 500);
  }
}
