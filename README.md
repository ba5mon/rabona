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

## RABONA Unlimited ($5/month or $45/year, Paddle)

`src/server/billing.ts`: Paddle Billing as merchant of record (Paddle collects sales tax/VAT worldwide).
Checkout opens in Paddle.js (`src/components/PaddleCheckout.tsx`, overlay); the server supplies the price
and the player id (`custom_data.playerId`), confirms the transaction on completion, and keeps the
subscription in sync from signed webhooks (`/api/billing/webhook`). "Manage billing" opens Paddle's
customer portal. Configure `PADDLE_API_KEY`, `PADDLE_PRICE_ID`, `PADDLE_PRICE_ID_YEARLY`, `NEXT_PUBLIC_PADDLE_CLIENT_TOKEN`
and `PADDLE_WEBHOOK_SECRET` (see `.env.example`). Without Paddle keys in development, subscribing grants a
labelled no-charge test subscription.

## How it works

| Piece | Where |
|---|---|
| Question bank: 126 questions, ~2,100 accepted answers, 10 categories | `src/server/kb/questions/*.ts` |
| Global aliases (CR7, Man Utd, PSG, FC Bayern…) | `src/server/kb/aliases.ts` |
| Answer validation: normalisation, aliases, unique surnames, typo tolerance | `src/server/kb/matcher.ts` |
| Daily schedule: saved per day, 3 days ahead, least-recently-used questions | `src/server/challenges.ts` |
| Fixed rarity tiers: familiarity data, list order, review | `src/server/kb/tiers.ts`, `src/server/scoring.ts` |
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

### Rarity (fixed tiers)

Every accepted answer has a fixed rarity tier, decided in advance and the same for every player
(`src/server/kb/tiers.ts`). What players type never changes a tier. It combines:

1. **Familiarity data:** yearly readership of the answer's English Wikipedia article (median month over the
   last 12, so one-off spikes don't count), measured by `npm run kb:familiarity` into
   `src/server/kb/familiarity.json`. Wrong article matches are corrected in `scripts/familiarity-titles.json`
   (`npm run kb:familiarity -- --review` lists doubtful ones).
   Harvested questions are measured by the harvest itself (each Wikidata answer's English Wikipedia
   article), stored with the question, and refreshed with it monthly.
2. **The curated answer list:** answers are listed most familiar first; the order counts for a fifth, and is
   all there is for answers without an article (nicknames, answers added before they are measured).
3. **Review:** editorial corrections in `src/server/kb/tier-overrides.ts`, and admin corrections at
   `/admin/tiers` (stored in the database, applied to answers given from then on).

Tiers are relative to the question: an answer is compared with its question's most familiar answers
(the 3rd most read, so one superstar doesn't push everyone else down). Within 2× of that: Common (10) ·
4×: Unusual (15) · 10×: Rare (30) · ~32×: Very Rare (60) · beyond: Legendary (85). One in a Million (100) goes
to a question's least familiar answers (up to 8% of them, at most 3) when they are also that obscure.
Wrong answers score 0.

A daily answer's tier is saved with it when submitted, so later tier corrections never change scores.
Games played under the old crowd-based scoring were rescored once with the fixed tiers at the upgrade
(`rescoreWithFixedTiers` in `src/server/service.ts`), so every result and table follows the new tiers.
Results still show what share of players gave each answer, for interest only. Re-run `npm run kb:familiarity` every few months.

### Adding questions

Add a `q(id, category, difficulty, text, answers)` entry. List answers most popular first, as
`"Canonical|alias|alias"`. Bound time-sensitive questions ("up to 2025") so the answer set stays
correct. Vary the wording ("Which club…?", "Who has…?", "…: pick one."): questions don't all start with
"Name a". Add the question's kind (person, club, nation, stadium…) to `scripts/kinds.json`, run
`npm run kb:familiarity -- <id>` for its tiers, then `npm run check:kb`.

## Moving to Supabase

1. Apply `supabase/schema.sql`.
2. Seed `questions`, `accepted_answers` and `answer_aliases` from the TypeScript bank.
3. Implement the `mutate`/`read` functions in `store.ts` against Supabase with the service role key,
   or replace the service functions with Postgres RPCs. Optionally link anonymous players to
   Supabase Auth via `players.auth_user_id`.
4. Schedule a 00:00 UTC job that writes settled scores to `daily_scores`.

## Question harvesting (Wikidata)

`src/server/harvest/` builds new questions from Wikidata (CC0): players who played for two
clubs, award winners, competition champions and club head coaches. Answer lists come ordered by fame
(Wikipedia language editions) with aliases for matching; lists with too few or too many answers are
skipped. Nothing goes live automatically: new questions and changed answers wait at `/admin/questions`
for an admin (`ADMIN_EMAILS`) to approve, edit or reject. Approved questions join the daily rotation and
Unlimited. A weekly GitHub Action (`.github/workflows/harvest-questions.yml`) calls `/api/cron/harvest`
with `CRON_SECRET`; the admin page also has a "Fetch new questions now" button.
