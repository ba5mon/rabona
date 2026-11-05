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
| `AUTH_URL` | `https://YOUR_DOMAIN`. Once it is your own domain, pages on the old `*.onrender.com` address redirect there (API routes stay reachable) |
| `NEXT_PUBLIC_CF_ANALYTICS_TOKEN` | optional: the token from Cloudflare → Analytics & Logs → Web Analytics (site playrabona.app) turns on cookieless visitor stats. Redeploy after setting it. Game stats are at `/admin/stats` (ADMIN_EMAILS only) |
| `VAPID_PUBLIC_KEY` / `VAPID_PRIVATE_KEY` | turn on daily reminders (Web Push). Generate both with `npx web-push generate-vapid-keys`; keep the private key secret and never change the pair later (existing subscriptions would stop working). Optional `VAPID_SUBJECT`, default `mailto:` your contact email |
| `IG_ACCESS_TOKEN` / `IG_APP_SECRET` / `IG_VERIFY_TOKEN` | Instagram auto-replies (see /admin/instagram). Either the long-lived Page access token of the Facebook Page linked to the Instagram account ("API setup with Facebook login", recommended) or an Instagram-login token starting with IG (refreshed automatically); the matching app secret; and any random string you also type into Meta's webhook setup. Webhook URL: `https://YOUR_DOMAIN/api/instagram/webhook`, field `comments` |
| `NEXT_PUBLIC_SENTRY_DSN` | optional: your Sentry project's DSN turns on crash reports (no IPs or cookies are sent). Redeploy after setting it |
| `ARCADE_OPEN` | `on` opens the Keepy-Uppy arcade (/arcade) to everyone. Unset, players see "Coming soon" and only admins (ADMIN_EMAILS) can play it |
| `COMING_SOON` / `PREVIEW_KEY` | `on` shows everyone a Coming soon page (legal pages stay open); open any page with `?preview=YOUR_KEY` to use the full site, `?preview=off` to drop it. Remove `COMING_SOON` to launch |
| `AUTH_GOOGLE_ID` / `AUTH_GOOGLE_SECRET` | your Google OAuth client. Create a new secret in Google Cloud; the current one was shared in chat |
| `PADDLE_API_KEY` | Paddle server API key: sandbox `pdl_sdbx_apikey_…` first, live `pdl_live_apikey_…` at launch |
| `PADDLE_PRICE_ID` | the $5/month price `pri_…` **in the same environment** as the keys |
| `PADDLE_PRICE_ID_YEARLY` | the $45/year price `pri_…`, same environment. Leave unset to offer monthly only |
| `PADDLE_PRICE_ID_LIFETIME` | the Founder's Pass: a **one-time** $30 price `pri_…` (no billing cycle, quantity 1–1), same environment. Lifetime Unlimited for the first 50 buyers. Leave unset to hide it |
| `NEXT_PUBLIC_PADDLE_CLIENT_TOKEN` | Paddle client-side token: `test_…` (sandbox), later `live_…` |
| `PADDLE_WEBHOOK_SECRET` | from the notification destination (step 5) |
| `NEXT_PUBLIC_LEGAL_NAME` | your company's legal name, e.g. `Rabona Games LLC` |
| `NEXT_PUBLIC_CONTACT_EMAIL` | a support/privacy email you monitor |
| `NEXT_PUBLIC_GOVERNING_STATE` | the US state your company is registered in, e.g. `Delaware` |

`NEXT_PUBLIC_…` values are built into the site, so **redeploy after changing them**.
Don't set `RABONA_DEV_LOGIN`; the local test sign-in and no-charge test subscription are disabled in
production builds automatically.

## 4. Domain

**Settings → Networking → Custom domain**, add your domain and create the DNS record Railway shows
at your registrar. HTTPS is automatic. (Until then you can test on the `*.up.railway.app` address;
use it in `AUTH_URL` and the Google/Paddle URLs below.)

## 5. Point Google and Paddle at the live site

**Google** ([Clients](https://console.cloud.google.com/auth/clients)):
- Add the authorized redirect URI `https://YOUR_DOMAIN/api/auth/callback/google`.
- In **Branding**, set the app name, your domain, and the links `https://YOUR_DOMAIN/privacy` and `https://YOUR_DOMAIN/terms`.
- In **Audience**, publish the app (move it from *Testing* to *In production*) so anyone can sign in. Name, email and profile are basic scopes, so this normally needs no lengthy verification.

**Paddle** (sandbox: [sandbox-vendors.paddle.com](https://sandbox-vendors.paddle.com); live: [vendors.paddle.com](https://vendors.paddle.com)):
- **Developer tools → Notifications → New destination**: URL `https://YOUR_DOMAIN/api/billing/webhook`,
  events `subscription.created`, `subscription.activated`, `subscription.updated`, `subscription.canceled`,
  `subscription.past_due`, `subscription.paused`, `subscription.resumed`, `subscription.trialing`,
  `customer.created`, `customer.updated`, `transaction.completed`, `transaction.payment_failed`.
  Put its secret key in `PADDLE_WEBHOOK_SECRET`. This destination is permanent infrastructure: don't delete it.
- **Checkout → Checkout settings**: set the default payment link to `https://YOUR_DOMAIN/unlimited`.
- **Live only**: add your domain under **Checkout → Website approval**; Paddle reviews the site (pricing,
  terms, privacy, refund policy) before live checkouts work.

## 6. Check the deployment

- `https://YOUR_DOMAIN/api/health` returns `{"ok":true,"storage":"postgres","persistentStorage":true}`
  (or `"storage":"file"` with a volume). If `persistentStorage` is `false`, neither `DATABASE_URL` nor
  `RABONA_DATA_FILE` is set and data will be lost on the next deploy (the logs also warn).
- Play a daily game, sign in with Google, open the profile.
- Subscribe in the Paddle sandbox with test card `4242 4242 4242 4242` (any future expiry, CVC `100`); check Unlimited unlocks and the destination's logs show 200s.
- Redeploy once and confirm your game and subscription are still there (proves the storage works).

## 7. Going live with payments

1. Complete Paddle's account verification (business and payout details) and get your domain approved.
2. Create the $5/month price in the **live** account, set live API key, price, client token and webhook secret, redeploy.
3. Make one real purchase yourself and refund it from the Paddle dashboard.

## Before launch

- [ ] Have a lawyer review `/privacy` and `/terms`. They're a sound starting point, not legal advice.
- [ ] Rotate the Google client secret that was pasted into chat, and delete the old Stripe test keys.
- [ ] Keep the service at **one instance**. Moving data to a database is the path to scaling.

## Updating the site

Push to the GitHub branch Railway watches; it builds and redeploys automatically. The daily question
schedule, players and subscriptions live on the volume and survive deploys. Don't remove a question from
the bank while it's scheduled (the next 3 days); see the README.
