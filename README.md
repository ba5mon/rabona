# RABONA: the rare-answer football quiz

Seven association-football questions a day, the same for everyone. A correct answer scores, and a
correct answer few people gave scores much more. Named after the rabona: the rare, cheeky finish
nobody sees coming.

```bash
npm install
npm run dev        # http://localhost:3000
npm run check:kb     # validates the question bank, aliases and matcher
npm run check:daily  # same questions for every player, midnight rollover, 120-day schedule
```

The daily game needs no account. Data is stored server-side in `.data/rabona.json`.
Copy `.env.example` to `.env.local` and fill in keys for sign-in and payments (see below).

## Accounts (Google)

Auth.js v5 (`src/auth.ts`). Each OAuth account is linked to a player; signing in adopts the
browser's guest player, so today's game and history carry over. Set `AUTH_SECRET`, and
`AUTH_GOOGLE_ID` and `AUTH_GOOGLE_SECRET`. Authorized redirect URI:
`{AUTH_URL}/api/auth/callback/google` (locally `http://localhost:3000/api/auth/callback/google`).
Set `AUTH_URL` in production. Publishing the Google consent screen (beyond test users) needs a
privacy policy and terms URL.

Locally, a **Local test sign-in** (name only) is available for testing; it is compiled out of
production builds (`NODE_ENV=production`) and can be hidden with `RABONA_DEV_LOGIN=off`.

## RABONA Unlimited ($5/month, Stripe)

`src/server/billing.ts`: Stripe Checkout (subscription mode), the Customer Portal for managing or
cancelling, and a webhook at `/api/billing/webhook` that keeps status in sync
(`checkout.session.completed`, `customer.subscription.created|updated|deleted`). Set
`STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, optionally `STRIPE_PRICE_ID`, and enable the Customer
Portal in the Stripe dashboard. Locally: `stripe listen --forward-to localhost:3000/api/billing/webhook`.
Without a Stripe key in development, subscribing grants a labelled no-charge test subscription.

Unlimited mode (`src/server/unlimited.ts`) is unranked by construction: it stores answers in
`player.unlimited` / `unlimitedAnswers` and never writes to `plays`, the only input to
leaderboards, streaks and daily stats. Today's and the next two days' daily questions are never
served in Unlimited.

## How it works

| Piece | Where |
|---|---|
| Question bank: 126 questions, ~2,100 accepted answers, 10 categories | `src/server/kb/questions/*.ts` |
| Global aliases (CR7, Man Utd, PSG, FC Bayern…) | `src/server/kb/aliases.ts` |
| Answer validation: normalisation, aliases, unique surnames, typo tolerance | `src/server/kb/matcher.ts` |
| Daily schedule: saved per day, 3 days ahead, least-recently-used questions | `src/server/challenges.ts` |
| Rarity scoring (frequency based) + labelled simulated baseline | `src/server/scoring.ts` |
| Game rules: server clock, one answer per question, in order | `src/server/service.ts` |
| Persistence (swap for Supabase) | `src/server/store.ts`, `supabase/schema.sql` |

Everything under `src/server` is `server-only`; answer lists never reach the browser. Today's
results, including other players' answers, stay locked until you finish.

### Daily questions

Every player gets the same seven questions in the same order. Each day's set is generated once and
saved (`db.challenges`, `daily_challenges` in Supabase); every request reads the saved set. The
schedule always covers today plus the next two days and rolls forward by itself at 00:00 UTC.
New days take the least-recently-used questions across several categories, so with 126 questions
nothing repeats for about 16 days. A game in progress at the reset can be finished on its own
questions for 10 minutes. Editing the bank never changes an already-scheduled day; don't delete a
question until its scheduled days have passed.

### Rarity

For each question, rarity = your answer's share of all valid answers that day:
≥20% Common (10) · 8–20% Unusual (15) · 3–8% Rare (30) · 1–3% Very Rare (60) · <1% Legendary (85) ·
nobody else gave it: One in a Million (100). Wrong answers score 0.

**Simulated baseline:** while a day has fewer than 100 real players (`RABONA_SIMULATED_UNTIL`), the
pool also includes 400 deterministic simulated answers per question, drawn from each question's
popularity curve (list order). They're labelled in the UI, never count as players and never appear
on leaderboards. Turn them off with `RABONA_SIMULATED_BASELINE=off`.

### Adding questions

Add a `q(id, category, difficulty, text, answers)` entry. List answers most popular first, as
`"Canonical|alias|alias"`. Bound time-sensitive questions ("up to 2025") so the answer set stays
correct. Then run `npm run check:kb`.

## Moving to Supabase

1. Apply `supabase/schema.sql`.
2. Seed `questions`, `accepted_answers` and `answer_aliases` from the TypeScript bank.
3. Implement the `mutate`/`read` functions in `store.ts` against Supabase with the service role key,
   or replace the service functions with Postgres RPCs. Optionally link anonymous players to
   Supabase Auth via `players.auth_user_id`.
4. Schedule a 00:00 UTC job that writes settled scores to `daily_scores`.
