# Razorpay setup (Cloudflare Pages)

Payment server = `functions/` folder (Cloudflare Pages Functions). Purana `services/payment-api/server.js` use nahi karna.

## 1. Supabase (ek baar)
SQL Editor me `supabase/payments.sql` run karein.

## 2. Cloudflare Pages
- Pages project is GitHub repo se connect karein. Build command: `npm run build`, output folder: `dist`.
- Settings > Variables and Secrets me ye 5 add karein (Production):
  - `SUPABASE_URL` (https://xxxx.supabase.co)
  - `SUPABASE_SERVICE_ROLE_KEY` (Supabase secret key, Secret type)
  - `RAZORPAY_KEY_ID`
  - `RAZORPAY_KEY_SECRET` (Secret type)
  - `RAZORPAY_WEBHOOK_SECRET` (Secret type, step 3 me banega)
- Deploy ke baad check: `https://<project>.pages.dev/plans` me 2 plans dikhne chahiye.

## 3. Razorpay Dashboard
- Settings > Webhooks > Add: URL `https://<project>.pages.dev/webhook`, event `payment.captured`, ek secret likhein (wahi `RAZORPAY_WEBHOOK_SECRET`).
- Pehle Test mode me test karein (key `rzp_test_...`). Live jane ke liye Live keys Cloudflare me badlein aur redeploy.

## 4. Android APK
GitHub > Settings > Secrets and variables > Actions > Variables:
`VITE_PAYMENT_API_URL` = `https://<project>.pages.dev` (end me / nahi), phir APK dobara build karein.

## Test
Login > Plans > Monthly Pro > Razorpay test UPI/card se pay > "Pro active ho gaya". Supabase me `subscriptions` aur `payment_transactions` (status paid) check karein.
