# RABONA: 10 daily Instagram posts

Images are in `out/` (1080×1440). Post one a day in order: day 5 asks a trick question and day 6 reveals the answer.
To change a post's wording, edit `post.html` and re-render (see the end of this file).

Tips
- Reply to comments in the first hour. Instagram shows posts with active threads to more people.
- Pin the best or funniest comment, and like the rarest answers so people come back to check.
- Use the same hashtag set throughout; swap in 1–2 topical tags when there's a big match.

Hashtags (pick 8–12): #football #soccer #footballquiz #footballtrivia #quiz #trivia #premierleague #laliga #championsleague #worldcup #footballfans #retrogaming #pixelart

---

## Day 1: Name the one nobody else will
**File:** `out/rabona-day-01.png`

> Football knowledge, scored differently. ⚽️
> RABONA is a free daily football quiz: 7 questions, the same for everyone. Every right answer scores, but the RARER your answer, the more points it's worth.
> 👇 Comment a footballer you think NOBODY else will name. Let's see who's really obscure.
> Play free every day, link in bio.

## Day 2: Barcelona and Real Madrid
**File:** `out/rabona-day-02.png`

> Name a player who has played for both Barcelona AND Real Madrid. 🔴🔵⚪️
> Everyone says Figo. Can you find the one nobody else does?
> 👇 Drop your rarest answer below. We'll like the most obscure ones.

## Day 3: How scoring works
**File:** `out/rabona-day-03.png`

> How RABONA scores:
> Common answer = scrappy goal (10). Rare = rocket (30). One in a million = the rabona (100). 🎯
> The fewer players who give your answer, the better your goal.
> 👇 What's the rarest football fact you know? Comment it, and let's find the nerds.

## Day 4: Premier League champions
**File:** `out/rabona-day-04.png`

> Only 7 clubs have ever won the Premier League. 🏆
> Name the one FEWEST people would think of.
> 👇 Comment your pick. Rarest wins.

## Day 5: Trick question
**File:** `out/rabona-day-05.png`

> Trick question 🧤
> Only ONE goalkeeper has ever won the Ballon d'Or. Who?
> No Googling. First correct comment gets bragging rights. Answer revealed tomorrow. 👀

## Day 6: Common vs rare (and yesterday's answer)
**File:** `out/rabona-day-06.png`

> Yesterday's answer: Lev Yashin (1963), still the only keeper to win the Ballon d'Or. Who got it? 🧤
> Today: Messi scored in a World Cup final, and so did Vavá. One is common, one is one in a million.
> 👇 Who ELSE scored in a World Cup final? Comment one. The rarer the better.

## Day 7: Derby day
**File:** `out/rabona-day-07.png`

> North London derby question 🔴⚪️
> Name a player who has played for both Arsenal AND Tottenham.
> 👇 Tag the friend who'll get this wrong, then drop your answer.

## Day 8: World Cup winners
**File:** `out/rabona-day-08.png`

> Only 8 countries have ever won the World Cup. 🌍🏆
> Brazil is the obvious one. Which is the answer nobody gives?
> 👇 Comment the rarest winner.

## Day 9: Post your score
**File:** `out/rabona-day-09.png`

> Today's seven are live. ⏱️
> 7 questions, 25 seconds each, the same for everyone in the world.
> Play, then come back and 👇 comment your score and your streak. Who's top today?
> Link in bio.

## Day 10: RABONA Unlimited
**File:** `out/rabona-day-10.png`

> One a day not enough? 🔥
> RABONA Unlimited: endless sets of seven, pick your topic, and a gold VIP badge on the tables.
> $5/month, or $45/year (save 25%). The daily game stays free for everyone.
> 👇 Which topic would you grind first: Players, Clubs, Transfers, Managers or World Cups?

---

### Re-rendering

From the Lemo-Opuscar library folder (it has the headless browser), with the post template in this folder:

```bash
cp ~/rabona/promo-posts/render.mjs ~/lemo-opuscar/.render-posts.mjs && cd ~/lemo-opuscar && node ./.render-posts.mjs
```

Facts used, checked against Wikidata on 2 Nov 2026: Lev Yashin is the only goalkeeper to have won the Ballon d'Or; 7 clubs have won the
Premier League (2025–26: Arsenal, a previous winner); 8 countries have won the men's World Cup (2026: Spain, a previous winner);
Luís Figo, Messi and Vavá are accepted answers in the game's own question bank; Sol Campbell, Emmanuel Adebayor, William Gallas and
Pat Jennings all played for both Arsenal and Tottenham.
