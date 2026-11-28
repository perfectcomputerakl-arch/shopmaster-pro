import { PLANS, json, missingEnv, getUser, razorpay, sbRest, sbHeaders } from "./_lib/shared.js";

export async function onRequestPost({ request, env }) {
  try {
    const miss = missingEnv(env, ["RAZORPAY_KEY_ID", "RAZORPAY_KEY_SECRET", "SUPABASE_URL", "SUPABASE_SERVICE_ROLE_KEY"]);
    if (miss.length) return json({ error: "Payment configuration missing.", missing: miss }, 500);

    const user = await getUser(env, request);
    if (!user) return json({ error: "Please login first." }, 401);

    const body = await request.json().catch(() => ({}));
    const planKey = body.plan_key || body.plan; // app sends "plan"
    const plan = PLANS[planKey];
    if (!plan) return json({ error: "Invalid or unavailable plan." }, 400);

    const order = await razorpay(env, "orders", {
      method: "POST",
      body: JSON.stringify({
        amount: plan.amount,
        currency: "INR",
        receipt: `sm_${crypto.randomUUID().replace(/-/g, "").slice(0, 32)}`,
        notes: { user_id: user.id, plan_key: planKey },
      }),
    });
    if (!order.ok || !order.body.id) {
      return json({ error: order.body?.error?.description || "Razorpay order creation failed." }, 502);
    }

    const db = await fetch(sbRest(env, "payment_transactions"), {
      method: "POST",
      headers: sbHeaders(env, { Prefer: "return=minimal" }),
      body: JSON.stringify({
        owner_id: user.id,
        razorpay_order_id: order.body.id,
        plan_key: planKey,
        amount_paise: plan.amount,
        currency: "INR",
        status: "created",
      }),
    });
    if (!db.ok) {
      const detail = await db.text().catch(() => "");
      return json({ error: "Transaction database error. Supabase me supabase/payments.sql run kiya?", detail: detail.slice(0, 300) }, 500);
    }

    return json({
      success: true,
      // both naming styles: the app reads keyId/orderId/label
      keyId: env.RAZORPAY_KEY_ID, key_id: env.RAZORPAY_KEY_ID,
      orderId: order.body.id, order_id: order.body.id,
      amount: plan.amount,
      currency: "INR",
      plan_key: planKey,
      plan_name: plan.name,
      label: plan.label,
      days: plan.days,
    });
  } catch (e) {
    return json({ error: e.message || "Internal server error." }, 500);
  }
}
