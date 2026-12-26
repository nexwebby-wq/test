# Living Desi — Architecture, Deployment & Setup Guide

## 1. Environment Variables
Copy `.env.example` to `.env` and populate only server-side secrets (never prefix private keys with `VITE_`):
- `APP_URL`: Public HTTPS origin (e.g. `https://livingdesi.com`)
- `SESSION_SECRET`: 32+ byte random string (`openssl rand -hex 32`)
- `STRIPE_SECRET_KEY`: Stripe Test Mode secret (`sk_test_...`) until production launch
- `STRIPE_WEBHOOK_SECRET`: Stripe Webhook signing secret (`whsec_...`)
- `RESEND_API_KEY` & `EMAIL_FROM`: Transactional email delivery credentials
- `ADMIN_PASSCODE` / `WAREHOUSE_PASSCODE` *(optional)*: Environment-level portal overrides

## 2. Supabase PostgreSQL Setup
1. Create a Supabase project in your target region.
2. Execute `/supabase/migrations/001_initial_schema.sql` in the Supabase SQL Editor to create all 27 relational tables and indexes.
3. Execute `/supabase/migrations/002_rls_policies.sql` to enable strict Row Level Security separating Customers, Ahmedabad Warehouse Staff, and Administrators.
4. Configure a Supabase Cron job (pg_cron) to invoke your scheduled supplier inventory check endpoint every 6 hours and mark unverified SKUs older than 72 hours as `unknown`.

## 3. Stripe Test Mode & Webhooks
1. In the Stripe Dashboard (Test Mode), copy your Secret Key (`sk_test_...`) into `STRIPE_SECRET_KEY`.
2. Add a webhook endpoint pointing to `<APP_URL>/api/webhooks/stripe` subscribed to:
   - `checkout.session.completed`
   - `checkout.session.expired`
   - `payment_intent.payment_failed`
3. Copy the signing secret (`whsec_...`) into `STRIPE_WEBHOOK_SECRET`.
4. Checkout will automatically verify webhook signatures and prevent duplicate order creation via idempotency keys.

## 4. Admin & Ahmedabad Warehouse Account Creation
- Visit `/admin` to complete the one-time **Initial Administrator Claim** form (hashes password with `scrypt` on the server and locks itself immediately after claim).
- Visit `/warehouse` to claim the initial **Ahmedabad Hub Coordinator** account, or add additional Admin / Warehouse accounts inside **Admin Dashboard -> Settings -> Team & Permissions**.

## 5. Build & Hosting (Hostinger Node.js / Cloud Run)
```bash
npm install
npm run build
NODE_ENV=production npm start
```
Ensure port `3000` (or `PORT` env var) is routed behind HTTPS with `X-Forwarded-Proto` and `X-Forwarded-Host` headers enabled.

## 6. Pre-Launch QA Checklist
- [ ] Browse all 10 catalog views (Women, Men, Ethnic Wear, Kurtas, Dresses, Shirts, Accessories, New Arrivals, Best Sellers, Sale)
- [ ] Filter by size, color, price range, and verified stock; verify unavailable/unknown variants disable purchase buttons
- [ ] Add items to bag, apply `WELCOME10`, verify cart persistence on refresh
- [ ] Validate USA ZIP & Canadian Postal Code in Checkout and review DDP vs DAP duties breakdown
- [ ] Track sample order `LD-2027-1001` (`priya.patel@example.com`) and verify 10-step timeline
- [ ] Claim Admin & Warehouse accounts, run an order through Steps 1–7 in Ahmedabad Warehouse Dashboard, and export Orders CSV from Admin
