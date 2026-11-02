# Deploying RABONA on Railway

RABONA stores all its data (players, games, subscriptions, the daily question schedule) in one JSON
file. It therefore runs as **one always-on Node server with a persistent volume**. Railway fits that
model, and Railway volumes can't be combined with replicas, which keeps it to a single server.
Vercel/Netlify-style serverless hosting won't work until the data moves to a database
(`supabase/schema.sql`).

## 1. Push the code to GitHub

The prepared work is committed on the branch `prepare-deploy`. Merge it into `main`, then create a
**private** repository on GitHub and push:

```
git checkout main
git merge prepare-deploy
git remote add origin https://github.com/YOUR_USER/rabona.git
git push -u origin main
```

`.env.local` (your keys) and `.data/` (local player data) are git-ignored and are never pushed.

## 2. Create the Railway service

1. In [Railway](https://railway.com), choose **New Project → Deploy from GitHub repo** and pick the repository.
2. Railway detects Next.js. Defaults: build `npm run build`, start `npm start` (listens on Railway's `PORT`). Leave them.
3. **Settings → Deploy → Healthcheck path**: `/api/health`.
4. **Add a volume** (right-click the service → *Attach volume*), mount path `/data`.
5. Turn on **volume backups** (daily is a good start).

## 3. Environment variables (service → Variables)

| Variable | Value |
|----------|-------|
| `DATABASE_URL` | a Postgres connection string, e.g. a free [Neon](https://neon.tech) database (needed on hosts without a persistent disk, such as Render's free plan) |
| `RABONA_DATA_FILE` | `/data/rabona.json`, only when you use a persistent volume instead of a database |
| `AUTH_SECRET` | a **new** secret: `openssl rand -base64 32` (don't reuse the local one) |
| `AUTH_URL` | `https://YOUR_DOMAIN` |
| `AUTH_GOOGLE_ID` / `AUTH_GOOGLE_SECRET` | your Google OAuth client. Create a new secret in Google Cloud; the current one was shared in chat |
| `STRIPE_SECRET_KEY` | start with `sk_test_…`; switch to `sk_live_…` at launch |
| `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY` | `pk_test_…`, later `pk_live_…` |
| `STRIPE_PRICE_ID` | the $5/month price **in the same mode** as the keys |
| `STRIPE_WEBHOOK_SECRET` | from the production webhook endpoint (step 5), not from `stripe listen` |
| `NEXT_PUBLIC_LEGAL_NAME` | your company's legal name, e.g. `Rabona Games LLC` |
| `NEXT_PUBLIC_CONTACT_EMAIL` | a support/privacy email you monitor |
| `NEXT_PUBLIC_GOVERNING_STATE` | the US state your company is registered in, e.g. `Delaware` |

`NEXT_PUBLIC_…` values are built into the site, so **redeploy after changing them**.
Don't set `RABONA_DEV_LOGIN`; the local test sign-in and no-charge test subscription are disabled in
production builds automatically.

## 4. Domain

**Settings → Networking → Custom domain**, add your domain and create the DNS record Railway shows
at your registrar. HTTPS is automatic. (Until then you can test on the `*.up.railway.app` address;
use it in `AUTH_URL` and the Google/Stripe URLs below.)

## 5. Point Google and Stripe at the live site

**Google** ([Clients](https://console.cloud.google.com/auth/clients)):
- Add the authorized redirect URI `https://YOUR_DOMAIN/api/auth/callback/google`.
- In **Branding**, set the app name, your domain, and the links `https://YOUR_DOMAIN/privacy` and `https://YOUR_DOMAIN/terms`.
- In **Audience**, publish the app (move it from *Testing* to *In production*) so anyone can sign in. Name, email and profile are basic scopes, so this normally needs no lengthy verification.

**Stripe** ([Webhooks](https://dashboard.stripe.com/webhooks)):
- Add an endpoint `https://YOUR_DOMAIN/api/billing/webhook` with the events
  `checkout.session.completed`, `invoice.paid`, `invoice.payment_failed`,
  `customer.subscription.created`, `customer.subscription.updated`, `customer.subscription.deleted`.
  Put its signing secret in `STRIPE_WEBHOOK_SECRET`.
- Save the **Customer portal** settings (allow cancel + update payment method).
- See [STRIPE_INTEGRATION_TODO.md](STRIPE_INTEGRATION_TODO.md) for the remaining Stripe items.

## 6. Check the deployment

- `https://YOUR_DOMAIN/api/health` returns `{"ok":true,"storage":"postgres","persistentStorage":true}`
  (or `"storage":"file"` with a volume). If `persistentStorage` is `false`, neither `DATABASE_URL` nor
  `RABONA_DATA_FILE` is set and data will be lost on the next deploy (the logs also warn).
- Play a daily game, sign in with Google, open the profile.
- Subscribe with test card `4242 4242 4242 4242`; check Unlimited unlocks and the webhook shows 200s in Stripe.
- Redeploy once and confirm your game and subscription are still there (proves the storage works).

## 7. Going live with payments

1. Activate your Stripe account (business details, bank account) so live charges are enabled.
2. Create the $5/month price in **live** mode, set live keys, live price and a live webhook secret, redeploy.
3. Make one real purchase yourself and refund it from the Stripe dashboard.

## Before launch

- [ ] Have a lawyer review `/privacy` and `/terms`. They're a sound starting point, not legal advice.
- [ ] Decide on Stripe Adaptive Pricing (local currencies) and US sales tax (Stripe Tax).
- [ ] Rotate keys that were pasted into chat: Stripe test secret, Google client secret.
- [ ] Keep the service at **one instance**. Moving data to a database is the path to scaling.

## Updating the site

Push to the GitHub branch Railway watches; it builds and redeploys automatically. The daily question
schedule, players and subscriptions live on the volume and survive deploys. Don't remove a question from
the bank while it's scheduled (the next 3 days); see the README.
