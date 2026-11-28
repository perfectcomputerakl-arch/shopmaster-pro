// ShopMaster Pro - public Pro plans (Cloudflare Pages Function)
import { PLANS } from "./_lib/shared.js";

export async function onRequestGet() {
  const plans = Object.entries(PLANS).map(([key, p]) => ({
    key,
    label: p.label,
    amount: p.amount / 100,
  }));
  return new Response(JSON.stringify(plans), {
    status: 200,
    headers: { "Content-Type": "application/json", "Cache-Control": "public, max-age=300" },
  });
}
