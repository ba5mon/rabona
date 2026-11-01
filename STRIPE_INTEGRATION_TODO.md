# Stripe integration: remaining setup

## Status (test mode)

- [x] `STRIPE_SECRET_KEY` (test) is in `.env.local`. Account: US, sandbox "environnement de test RABONA".
- [x] Product "RABONA Unlimited" and its $5/month price created; `STRIPE_PRICE_ID` is set.
- [x] Server creates Checkout Sessions with all Checkout Studio parameters (verified against the Stripe API).
- [x] `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY` (test) is set.
- [x] End-to-end test payment (card 4242): embedded form → $5.00 USD charged → return page → Unlimited unlocked; subscription `active` in Stripe with the player's id in metadata.
- [x] Stripe CLI installed (`stripe` 1.55.6, Homebrew) and `STRIPE_WEBHOOK_SECRET` set. Verified: real `customer.subscription.updated` events reach `/api/billing/webhook`, pass signature checks and update the player; forged requests get 400.
- [x] Recommended billing events handled: `invoice.paid` (renewals, clears payment warnings) and `invoice.payment_failed` (subscription goes `past_due`, Unlimited pauses, the player sees an "update your card" warning). Verified with a real declined card then a successful payment.
- [ ] Customer portal settings saved in the Dashboard (step 3 below).
- [ ] Decide on Adaptive Pricing: Stripe currently offers buyers their local currency (e.g. QAR 18.95 instead of $5.00). Toggle it in [Adaptive Pricing settings](https://dashboard.stripe.com/test/settings/adaptive-pricing).
- [ ] Live mode: live keys, live price and a webhook endpoint at your production domain.

RABONA Unlimited ($5/month) uses Stripe Checkout with the **embedded form** (`ui_mode: "form"`):
players pay inside the `/unlimited` page instead of being redirected to a Stripe page.

## Values to Replace

There are no placeholder values in the code. `mode` and `line_items` already had real values and
were kept as they were:

**Files containing these values:**
- [src/server/billing.ts](src/server/billing.ts)

| Field | Current Value | What to Set |
|-------|--------------|-------------|
| mode | `subscription` | Nothing. Correct for a monthly subscription. |
| line_items | `STRIPE_PRICE_ID` = `price_1UWu11EoqEqdVNqaYJbQtLLz` ("RABONA Unlimited", $5.00 USD / month, lookup key `rabona_unlimited_monthly`, **test mode**) | Done in test mode. For live mode, create the same price there and set the live `price_...` ID. |

The values you must provide are environment variables (see Setup below):

| Variable | Where it comes from |
|----------|---------------------|
| `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY` | `pk_test_...` from [API keys](https://dashboard.stripe.com/test/apikeys) |
| `STRIPE_SECRET_KEY` | `sk_test_...` from [API keys](https://dashboard.stripe.com/test/apikeys) |
| `STRIPE_WEBHOOK_SECRET` | `whsec_...` from `stripe listen` (local) or your webhook endpoint (production) |
| `STRIPE_PRICE_ID` (optional) | `price_...` of your $5/month price |

## Configured Parameters

These parameters were configured in Checkout Studio and are already set correctly.

**Files containing these parameters:**
- [src/server/billing.ts](src/server/billing.ts) (Checkout Session)
- [src/components/StripeCheckoutForm.tsx](src/components/StripeCheckoutForm.tsx) (Stripe.js, appearance, form)

| Parameter | Value |
|-----------|-------|
| ui_mode | `form` |
| billing_address_collection | `auto` |
| phone_number_collection | `{ enabled: false }` |
| automatic_tax | `{ enabled: false }` |
| payment_method_collection | `always` |
| submit_type | `auto` |
| integration_identifier | `custom_embedded_web_0001` |
| appearance | `stripe` theme, spaced inputs, 4px radius, white background (as configured) |
| form layout | `expanded` |

Also on the session (not from Checkout Studio):

| Parameter | Why it's there |
|-----------|----------------|
| `return_url` | Required by the embedded form. Stripe returns the player to `/unlimited?checkout=success&session_id={CHECKOUT_SESSION_ID}`. Replaces the old `success_url` / `cancel_url`, which the embedded form doesn't use. |
| `client_reference_id`, `metadata.playerId`, `subscription_data.metadata.playerId` | Link the payment and subscription to the RABONA player, so the webhook and return page unlock Unlimited for the right account. Removing them would break fulfilment. |
| `customer` / `customer_email` | Reuse the player's existing Stripe customer, or prefill their sign-in email. |

`allow_promotion_codes` was removed because it isn't part of the Checkout Studio configuration.

## Setup

1. **API keys (test mode).** In [API keys](https://dashboard.stripe.com/test/apikeys), copy the publishable and secret keys into `.env.local`:
   ```
   NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY=pk_test_...
   STRIPE_SECRET_KEY=sk_test_...
   ```
2. **Webhook (local).** Install the Stripe CLI (`brew install stripe/stripe-cli/stripe`), run `stripe login`, then:
   ```
   stripe listen --forward-to localhost:3000/api/billing/webhook
   ```
   Copy the `whsec_...` it prints into `STRIPE_WEBHOOK_SECRET` in `.env.local`. Keep it running while testing.
   Already done for this machine. To forward events in a new terminal session without `stripe login`, run this from the project folder (use the port your dev server prints):
   ```
   set -a; . ./.env.local; set +a
   stripe listen --api-key "$STRIPE_SECRET_KEY" --events checkout.session.completed,invoice.paid,invoice.payment_failed,customer.subscription.created,customer.subscription.updated,customer.subscription.deleted --forward-to localhost:3000/api/billing/webhook
   ```
   The signing secret stays the same between runs, so `.env.local` doesn't need updating.
3. **Customer portal.** Open [Customer portal settings](https://dashboard.stripe.com/test/settings/billing/portal), allow customers to cancel subscriptions and update payment methods, and **Save**. The "Manage billing" button on the profile page needs this.
4. **Product and price (recommended).** Create the $5/month price and set `STRIPE_PRICE_ID`.
5. **Restart the dev server** after editing `.env.local`. Next.js reads `NEXT_PUBLIC_` variables at startup.
6. **Production.** Repeat with live keys in your host's secret manager (not in files). Add a webhook endpoint at `https://YOUR_DOMAIN/api/billing/webhook` in [Webhooks](https://dashboard.stripe.com/webhooks) with the events `checkout.session.completed`, `invoice.paid`, `invoice.payment_failed`, `customer.subscription.created`, `customer.subscription.updated` and `customer.subscription.deleted`, and use its signing secret. Set `AUTH_URL` to your domain.

## Project structure

| File | Purpose |
|------|---------|
| [src/server/billing.ts](src/server/billing.ts) | Creates the Checkout Session, verifies webhooks, syncs subscriptions, opens the customer portal |
| [src/components/StripeCheckoutForm.tsx](src/components/StripeCheckoutForm.tsx) | Loads Stripe.js from js.stripe.com and mounts the embedded form (new) |
| [src/app/unlimited/page.tsx](src/app/unlimited/page.tsx) | Paywall: shows the form, handles the return from Stripe |
| [src/app/api/billing/checkout/route.ts](src/app/api/billing/checkout/route.ts) | `POST`: returns `{ client_secret }` |
| [src/app/api/billing/webhook/route.ts](src/app/api/billing/webhook/route.ts) | Stripe webhook (raw body, signature-verified) |
| [src/app/api/billing/sync/route.ts](src/app/api/billing/sync/route.ts) | Confirms the session on return, so access is instant even if the webhook is slow |
| [src/app/api/billing/portal/route.ts](src/app/api/billing/portal/route.ts) | Opens Stripe's customer portal (manage or cancel) |

## How it works

1. A signed-in player clicks **Subscribe** on `/unlimited`.
2. The server creates a Checkout Session (`ui_mode: "form"`, `mode: "subscription"`) and returns its `client_secret`.
3. The page loads Stripe.js, runs `initCheckoutFormSdk({ clientSecret, appearance })`, and mounts the form. Card details go straight to Stripe in an iframe and never touch RABONA's server.
4. On **Subscribe** in the form, `confirm()` charges the card and Stripe redirects to the `return_url`.
5. The return page calls `/api/billing/sync`, which fetches the session from Stripe and marks the player as subscribed. The webhook does the same independently and keeps renewals, cancellations and failed payments in sync.
6. Unlimited checks `status` (active or trialing) and the current period end on every request.

Without `STRIPE_SECRET_KEY` (local development only), **Subscribe** grants a labelled no-charge test subscription instead, so the rest of the app can be tested.

## Testing

Use test keys, then pay with [test cards](https://docs.stripe.com/testing#cards) (any future expiry, any CVC, any ZIP):

| Scenario | Card number |
|----------|-------------|
| Payment succeeds | `4242 4242 4242 4242` |
| Requires 3D Secure authentication | `4000 0025 0000 3155` |
| Declined | `4000 0000 0000 9995` |

Check it worked: the paywall turns into the Unlimited game, the profile shows "Active", and the payment appears under [Payments](https://dashboard.stripe.com/test/payments). Test cancelling via **Manage billing** on the profile page.

## Next steps

- **US sales tax.** `automatic_tax` is off, as configured. Some US states tax digital subscriptions. If that applies to you, turn on [Stripe Tax](https://dashboard.stripe.com/test/tax) and set `automatic_tax: { enabled: true }`.
- **Failed renewals.** `past_due` subscriptions lose access automatically. Enable Smart Retries and customer emails in [Billing settings](https://dashboard.stripe.com/test/settings/billing/automatic).
- **Database.** Subscriptions are stored on the player record (`.data/rabona.json` locally). Move to a hosted database (see `supabase/schema.sql`) before running several server instances.
- **Legal.** Add terms of service and a refund/cancellation policy before going live.

## Resources

- Stripe support: https://support.stripe.com
- Stripe MCP server (for AI tooling): https://docs.stripe.com/mcp
- Embedded form guide: https://docs.stripe.com/checkout/form/quickstart
- Testing: https://docs.stripe.com/testing
