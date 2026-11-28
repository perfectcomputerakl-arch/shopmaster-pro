import { PLANS, json, missingEnv, getUser, razorpay, hmacHex, safeEqual, sbRest, sbHeaders, activatePro } from "./_lib/shared.js";

export async function onRequestPost({ request, env }) {
  try {
    const miss = missingEnv(env, ["RAZORPAY_KEY_ID", "RAZORPAY_KEY_SECRET", "SUPABASE_URL", "SUPABASE_SERVICE_ROLE_KEY"]);
    if (miss.length) return json({ error: "Payment configuration missing.", missing: miss }, 500);

    const user = await getUser(env, request);
    if (!user) return json({ error: "Please login first." }, 401);

    const { razorpay_order_id, razorpay_payment_id, razorpay_signature } = await request.json().catch(() => ({}));
    if (!razorpay_order_id || !razorpay_payment_id || !razorpay_signature) {
      return json({ error: "Payment details missing." }, 400);
    }

    // Transaction must belong to this user
    const txRes = await fetch(
      sbRest(env, `payment_transactions?owner_id=eq.${user.id}&razorpay_order_id=eq.${encodeURIComponent(razorpay_order_id)}&select=*`),
      { headers: sbHeaders(env) }
    );
    const txs = await txRes.json().catch(() => []);
    if (!txRes.ok || !txs.length) return json({ error: "Transaction not found." }, 404);
    const tx = txs[0];

    if (tx.status === "paid") {
      if (tx.razorpay_payment_id !== razorpay_payment_id) return json({ error: "Transaction already processed." }, 409);
      return json({ success: true, verified: true, message: "Payment already verified." });
    }

    const plan = PLANS[tx.plan_key];
    if (!plan || tx.amount_paise !== plan.amount || tx.currency !== "INR") {
      return json({ error: "Invalid payment amount or plan." }, 400);
    }

    // Signature from Razorpay checkout
    const expected = await hmacHex(env.RAZORPAY_KEY_SECRET, `${razorpay_order_id}|${razorpay_payment_id}`);
    if (!safeEqual(expected, razorpay_signature)) {
      return json({ error: "Payment signature verification failed." }, 400);
    }

    // Ask Razorpay directly about the payment
    let pay = await razorpay(env, `payments/${encodeURIComponent(razorpay_payment_id)}`);
    if (!pay.ok) return json({ error: "Unable to verify Razorpay payment." }, 502);

    // If auto-capture is off in the Razorpay dashboard, capture it now.
    if (pay.body.status === "authorized") {
      const cap = await razorpay(env, `payments/${encodeURIComponent(razorpay_payment_id)}/capture`, {
        method: "POST",
        body: JSON.stringify({ amount: plan.amount, currency: "INR" }),
      });
      if (cap.ok) pay = cap;
    }

    const p = pay.body;
    if (p.id !== razorpay_payment_id || p.order_id !== razorpay_order_id || p.amount !== plan.amount || p.currency !== "INR" || p.status !== "captured") {
      return json({ error: "Payment is not captured or payment details do not match." }, 400);
    }

    const result = await activatePro(env, tx, razorpay_payment_id);
    if (!result.ok) return json({ error: result.error, payment_verified: true }, 500);

    return json({
      success: true,
      verified: true,
      already: !!result.already,
      subscription: result.already ? undefined : { plan: "pro", status: "active", expires_at: result.expires_at },
    });
  } catch (e) {
    return json({ error: e.message || "Internal server error." }, 500);
  }
}
