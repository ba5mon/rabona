# RABONA: notes for Claude

RABONA is a daily football trivia web game ("the rarest correct answer wins"), live at https://playrabona.app.
Marketing material (reels, posts, captions) lives in the separate private repo `ba5mon/rabona-marketing`.
Setup, hosting and every environment variable are documented in `DEPLOY.md`; read it before touching config.

## Stack
- Next.js 15 App Router, React 19, Tailwind v4, Auth.js v5 (Google sign-in, plus a dev Credentials login).
- Hosted on Render (Starter, Frankfurt). **Pushing to `main` deploys to production.**
- Neon Postgres (eu-central-1), Paddle Billing, Cloudflare DNS for playrabona.app, web push (VAPID), optional Sentry.
- Commands: `npm run dev`, `npm run build`, `npm run lint`, `npm run check:kb`, `npm run check:daily`,
  `npm run check:lang`, `npm run check:remark`, `npm run check:manager`.
  Storage: `scripts/check-store.ts` (checks against a Neon branch copy via `CHECK_DB_URL`) and
  `scripts/rows-to-parts.ts` (rollback helper); both are described in `DEPLOY.md`.
- `npm run build` reads `.env.local`, whose `DATABASE_URL` is the Neon `dev` branch, not production.

## How the code is organised (the parts that bite)
- `src/server/store.ts`: the whole game state is one in-memory document. `mutate()` changes it in memory and a
  write-behind flush saves it about 2 s later (retries on failure, flushes on SIGTERM). Saved one row per item in the
  table `rabona_rows`: `p:<playerId>`, `play:<date>:<playerId>`, `arc:<date>:<playerId>`, `k:<section>` for the
  small sections; only rows whose sha1 changed are sent, and rows that disappeared are deleted. Past play days must
  be marked with `touchPlayDays()` to be checked. Every 10 minutes the log reports saves, rows and MB sent.
  Older layouts are read once for migration and must stay untouched: `rabona_parts` (one row per section and day,
  until Nov 2026; `scripts/rows-to-parts.ts` rebuilds it for a rollback) and the original `rabona_state` row.
- Shared state lives on `globalThis` (`__rabonaDb`, `__rabonaFlush`, `__rabonaRows`, `__rabonaBoards`,
  `__rabonaKeepyBoards`, the board cache), because Next loads modules once per route bundle. New caches go there too.
- `src/middleware.ts`: redirect from the old onrender.com address to the canonical domain (`src/lib/move.ts`), then the
  coming-soon gate (`src/lib/gate.ts`: `COMING_SOON`, `PREVIEW_KEY`, the `OPEN_PAGES` / `OPEN_API` lists), then the
  `rb_pid` cookie. The gate also has an "updating" mode (/updating): ON unless `UPDATING=off` on Render.
- Answer matching: `src/server/kb/matcher.ts` and `normalize.ts` (aliases, nickname combos such as "Ronaldo CR7",
  shared names that ask "Which one do you mean?", sound-alike `soundKey`, weighted typo cost). Extra spellings from the
  admin "Common misses" page are merged in `src/server/kb/bank.ts` (`withExtras`).
- Scoring uses fixed rarity tiers (`scoreFixed`, with `tierOverrides` set on /admin/tiers).
- Answer corrections: `src/server/kb/corrections.ts` (hand-checked adds and removes for the Wikidata-built banks, survive the
  weekly rebuild; also `RENAMED` for vandalized shown names, `JUNK_ALIASES`, and `WRONG_LINKS` for a player–club link
  that's wrong in every question naming the club). The banks include summer-2026 transfers: check a surprising link on
  the web before calling it wrong; admins can also add answers and remove wrong ones on /admin/schedule (`db.extraAnswers`,
  `db.removedAnswers`; removing never takes points away). "AI check" there asks Claude (`src/server/ai-check.ts`,
  needs `ANTHROPIC_API_KEY` on Render) to fact-check a question.
- Admin pages are under `src/app/admin/` (questions, schedule, tiers, misses, reports, stats, vouchers, instagram);
  admins are the emails in the `ADMIN_EMAILS` env var (`isAdmin()` in `src/server/http.ts`).
- Instagram comment auto-replies: `src/server/instagram.ts`, webhook `/api/instagram/webhook`, admin /admin/instagram.
- RABONA Manager (/manager, `src/server/manager/`, shared rules `src/lib/manager.ts`, pages `src/app/manager/`): build an
  XI of real footballers on a 100M budget (max 3 per club), formation + tactic, one league match a day at 18:00 UTC.
  Leagues of 20 (computer teams fill the gaps), 19 matchdays + 2 days off per season from `MANAGER_START`, top 3 up /
  bottom 3 down; tier 1 holds 20 teams, each tier below 3× more. Everything is played lazily by `settle()` at the start
  of every manager request (seeded engine in `sim.ts`, so results can't be re-rolled); 3 new signings a day once a team
  has played. Rows: `mgt:<playerId>` team, `mgl:<leagueId>` league, `mgd:<date>:<leagueId>` matchday (a day row, so
  only today's/yesterday's are re-checked on save). Coins per match and per final position (once, `db.payouts`
  `manager:<league>:<player>`). Gate: `MANAGER_OPEN` / `MANAGER_OPEN_AT` (admins can test friendlies while locked).
  The market `players.json` (about 2,200 current players in 16 leagues) is rebuilt with `python3 scripts/manager-players.py`
  (Wikidata + Wikipedia views; needs query.wikidata.org and wikimedia.org; slow because of rate limits, cached in
  `.manager-cache/`). Check: `npm run check:manager`.
- Menu: a ☰ drawer on every screen size (`Shell.tsx`); the bottom of the screen is kept free for ads.
- Nominees and trophies (`src/server/awards.ts`, /nominees): nominee points = daily rarity points + a Keepy-Uppy
  bonus per day's finish (only while the arcade is open). Weeks (Mon–Sun), months and years (to 31 Dec), UTC, are
  settled lazily after they end into `db.awards`; first awards: week of 9 Nov 2026, Nov 2026, 2026. The current
  holder's POTW/POTM/POTY badge shows by their name on the tables.
- Coins (earned only, never sold), achievements and daily tasks: `src/lib/economy.ts` (definitions),
  `src/server/economy.ts` (credits; finished days' table rewards and trophies paid once each, recorded in
  `db.payouts`, from 9 Nov 2026). Store: `src/lib/store-items.ts`, `src/server/shop.ts`, /store; premium kit patterns
  and colourways are checked on profile save; the look (bg, frame, name colour, flair) shows on every table.
- Languages (en, es, fr, pt, ar with right-to-left; Arabic letters in the owner's Pixel AE font, `src/fonts/pixel-ae-*.woff2`, no vowel marks since it has none): `rb_lang` cookie (from Accept-Language on the first visit,
  picker in the menu); UI text in `<T>` (`src/components/T.tsx`), dictionaries `src/i18n/<lang>.json` keyed by the
  English text (missing → English). Admin and legal pages stay English. Bank question patterns are translated in
  `src/server/question-i18n.ts` (in Arabic, club/competition/award names too, from `src/server/kb/arabic-names.json`,
  built by `npx tsx scripts/arabic-names.ts [Q-ids of newly approved harvested questions]`; hand edits there win); hand-written questions one by one in `src/server/kb/question-text.json` (by id: a
  new hand-written question needs its four translations there). API error messages are translated too (`handle()` in
  `src/server/http.ts`, same dictionaries). New player-facing text: wrap it in `<T>` (or `useT()` for attributes and
  canvas text) and add the four translations.
- Answers in the players' languages: `src/server/kb/names-i18n.ts` gives every answer its other names: every country
  in es/fr/pt/ar (from Intl.DisplayNames, so all countries work) plus everyday forms (EEUU, Holanda, أمريكا), and
  `EXONYMS` for clubs and players called differently (Bayern Múnich, إشبيلية, البارسا, تشافي, Arab players' Arabic
  names). Latin ones become aliases in `compile()`; Arabic ones are matched whole first. Other Arabic input is matched
  by consonant skeleton (`src/server/kb/arabic.ts`: "ميسي" = Messi), then by surname, then loosely as "Did you mean
  …?". When a name isn't recognised, add it to `EXONYMS`. Checks: `npm run check:lang`.
- Adding an answer (/admin/schedule, Common misses) re-marks earlier answers (`remarkAnswers` in
  `src/server/harvest/index.ts`): spellings in any language, and close misspellings of the newly added answer only
  (the player couldn't be asked "Did you mean" then); it clears the tables' cache. Coins for a day's table and
  settled weekly/monthly awards are paid once and aren't recalculated. Check: `npm run check:remark`.
- Added answers (admin, Common misses, corrections.ts) are merged by `mergeExtras` (`src/server/kb/bank.ts`): a name
  that is another name of an answer already there ("Pep", "UAE", "الامارات", "Couthino", a first name or misspelling
  that fits one answer) becomes a spelling of it and shares its tier; only really new names become answers. New ones
  are measured on Wikipedia (`src/server/kb/added-views.ts`, stored in `db.extraViews`) when added, so their tier
  comes from their fame like every other answer (before, they all came out One in a Million / Legendary).
- Tiers are corrected both ways (owner's choice, 14 Nov 2026): changing a tier on /admin/tiers also re-scores the
  answers already given with that answer (`src/server/rescore.ts`). Removing an answer still never takes points away.
- One-time fixes (`src/server/fixes.ts`) hold up requests until they finish; a slow one (network calls) gets
  `background: true` and runs after them without blocking.
- Scripts run outside Next import `scripts/shim-next.ts` first (stubs `next/headers` and Auth.js); the checks set
  `RABONA_OFFLINE` so they make no Wikipedia calls.
- Reading live data for checks: a Neon branch copy of `production` with `expires_at` (read-only endpoint, via the
  Neon API); each copy has a new endpoint host, which the cloud environment's network allowlist must include.
- No emoji in the UI (owner's rule): icons are pixel grids in `src/components/PixelIcon.tsx` (menu, achievements,
  store flairs, streak flame, locks). Share texts, push notifications and Instagram replies still use emoji.
- Accented letters: Press Start 2P squashes its accented capitals, so `src/fonts/press-start-2p-accents.woff2`
  (built by `scripts/press-start-accents.py`: full-size letter + pixel accent above) comes first wherever Press
  Start 2P is used (`--font-accents`).
- Header: on phones Support is a pixel heart and Sign in a pixel player icon; the desktop nav shows icons only between
  1024 and 1280 px and labels from 1280 px (it doesn't fit otherwise in fr/es).

## Rules (from the owner; always follow)
- **Secrets:** never commit `.env.local` or `.neon`, never put secrets in code, chat or the repo. Secrets go straight
  into Render's environment (or the cloud environment settings). Instagram tokens and app secrets: Render only.
- **Commit or push only when the owner asks.** Remember that a push to `main` deploys the live site.
- **Production database:** don't read or write it directly. For checks, use a Neon branch copy with an expiry date.
- **Paddle guardrails (owner's words):** "Some Paddle entities are part of the running system, not test litter. At no
  point — not now, not after testing, not when I say we're done — do you delete them or offer/suggest deleting them as
  'cleanup.' … The webhook notification destination (and its signing secret) … Products and prices backing the 3-tier
  pricing page. Any customers, subscriptions, or transactions in Paddle or in my database — these are live state
  mirrored from real events, never disposable. … The one exception: a throwaway artifact YOU just created purely to
  test … you may clean up ONLY that, and only after naming it and asking me first. … When in doubt, leave it and ask —
  never delete a Paddle entity or DB row to 'tidy up.'"
- Don't create accounts or enter passwords for the owner.

## Current status and open items
- **Keepy-Uppy arcade** (`/arcade`; `src/lib/keepy.ts`, `src/components/game/KeepyGame.tsx`, `src/server/arcade.ts`)
  is **open to players** (the owner opened it with the switch on Render). **Owner's rule: don't touch Keepy-Uppy**
  (the game, its rules and tuning); the owner has done the fixes already.
  - It includes the "kick zone" (live before Nov 2026): the player is part of the game
    logic (runs after the ball at about 3.9 m/s), a tap only touches the ball below head height and within a leg's
    reach of the kicking foot, a kick at thin air needs 1/6 s to recover (so mashing doesn't pay), a reach band on the
    grass glows gold when the ball is playable, and the server replay uses the same rules. Difficulty is tuned with
    `npx tsx scripts/keepy-sim.ts`: casual ≈ 13 touches on average, good players 100+.
  - The switch: on Render, `ARCADE_OPEN=on` (opens now) or `ARCADE_OPEN_AT=<ISO date-time>` (opens by itself then, with a
    countdown on /arcade and the home card until then; scores from before that moment never show in the tables). The home card (Play) and the High Scores link follow the switch
    by themselves (`src/lib/arcade.ts`). A launch reel is ready in rabona-marketing (`arcade-reel/`).
- Instagram auto-replies: code is done; the owner's Meta setup isn't finished (Page token, app secret and verify token
  on Render, webhook subscription, Meta Advanced Access later).
- Sentry: wired up, but `NEXT_PUBLIC_SENTRY_DSN` isn't set on Render yet.
- **Render bandwidth (Nov 2026):** the old storage re-sent whole sections to Neon on every save and used ~172 GB of
  the 5 GB included in the first days after launch. Fixed by row storage (branch `fix/per-row-storage`, which also
  saves every 2 s instead of 300 ms). Until it is on `main`, the overage keeps growing. After a deploy, the log line
  every 10 minutes shows MB sent; see "Bandwidth" in `DEPLOY.md`. Any change to `store.ts` must keep saves per row.
- Not urgent: 1,985 of 14,783 players never played (a record is made on the first page load, so bots count);
  `render.yaml` still says `plan: free` while the service runs on Starter.
- Owner's to-dos outside the code: rotate the Google client secret, delete the old Stripe test keys (they're also
  still in `.env.local`), lawyer review of `/privacy` and `/terms`.

## Working in a cloud session
- There is no `.env.local` here. Most code changes don't need it; for running the app locally, the needed variables
  must be added in the cloud environment settings (see `DEPLOY.md` for the list), never committed.
- Work on a branch; the owner merges to `main` when happy, which deploys.
