import "server-only";
import { addAnswers, editAnswers, remarkAnswers } from "./harvest";
import { getQuestion, isReserve, isUnlimitedOnly } from "./kb/bank";
import { CORRECTIONS, RENAMED } from "./kb/corrections";
import { syncGenerated } from "./kb/generated";
import { QUESTION_BANK } from "./kb/questions";
import { compile, isTranslatedName, matchAnswer } from "./kb/matcher";
import { hasArabic } from "./kb/arabic";
import { loadChallenges, questionsFor } from "./challenges";
import { measureAdded } from "./kb/added-views";
import { rescoreQuestion } from "./rescore";
import { normalize } from "./kb/normalize";
import { scoreFixed } from "./scoring";
import { mutate, read, touchPlayDays } from "./store";
import { removeAnswers } from "./ai-check";
import { regradeGolazo } from "./golazo";

/**
 * One-time corrections to live data, each run once per database (db.fixes) on the first request after the
 * deploy that adds it. Keep old entries: a database restored from a backup gets them again.
 */
/** `background`: slow fixes (network calls) that run after the others without holding up requests. */
const FIXES: { id: string; run: () => Promise<void>; background?: boolean }[] = [
  {
    // 5 Nov 2026: the harvested Golden Shoe question had Wikidata's incomplete list (no Kevin Phillips, but
    // Klose, Thomas Müller and Miedema, who never won it). Give it the full list of winners and re-mark: every
    // player who named a real winner gets their goal and points.
    id: "2026-11-05-golden-shoe",
    run: async () => {
      const approved = await read((db) => db.generatedQuestions["wd-award-Q233454"]?.status === "approved");
      const winners = QUESTION_BANK.find((q) => q.id === "aw-golden-shoe")?.answers;
      if (!approved || !winners) return;
      const { remarked } = await editAnswers("wd-award-Q233454", winners, "auto: Golden Shoe fix");
      console.log(`[rabona] Golden Shoe fix: ${remarked} answers re-marked correct`);
    },
  },
  {
    // 5 Nov 2026: the Wikidata-built questions only knew each player's current club (Wikidata ranks it
    // "preferred", which hid the others), so Lewandowski, Vidal, Coutinho and many more were missing from
    // "played for both" and "international at" lists. The banks are rebuilt with every club; re-mark the
    // daily answers already given to those questions so everyone who named a right player gets their points.
    id: "2026-11-05-all-clubs",
    run: async () => {
      const ids = await read((db) => [...new Set(Object.values(db.challenges).flatMap((c) => c.questionIds))]);
      let total = 0;
      for (const id of ids.filter((i) => isReserve(i) || isUnlimitedOnly(i))) total += await remarkAnswers(id);
      console.log(`[rabona] all-clubs fix: ${total} answers re-marked correct`);
    },
  },
  {
    // 7 Nov 2026: the 116 player reports up to 7 Nov 13:25 UTC, fact-checked. Adds the right answers that were
    // missing (and common spellings of them), re-marks every daily answer already given to those questions so
    // the players get their goals and points, then marks those reports resolved. Nothing is taken away.
    id: "2026-11-07-player-reports",
    run: async () => {
      const ADD: Record<string, string[]> = {
        // Head coaches of Bayern, caretakers included (Wikidata knew only 13). Aaron Danks: interim since Kompany fell ill, Oct 2026.
        "wd-managers-Q15789": [
          "Franz Beckenbauer|Beckenbauer|Beckenbaur|Bekenbauer|Franz Beckenbaur|Franz", "Felix Magath|Magath",
          "Søren Lerby|Soren Lerby|Lerby", "Udo Lattek|Lattek", "Branko Zebec|Zebec", "Willy Sagnol|Sagnol",
          "Reinhard Saftig|Saftig", "Richard Kohn|Kohn|Richard Dombi|Little Dombi|Dombi", "Dettmar Cramer|Cramer",
          "Pál Csernai|Pal Csernai|Csernai", "Gyula Lóránt|Gyula Lorant|Lorant", "Erich Ribbeck|Ribbeck",
          "Otto Rehhagel|Rehhagel", "Klaus Augenthaler|Augenthaler", "Zlatko Čajkovski|Zlatko Cajkovski|Cajkovski|Tschik Cajkovski",
          "Aaron Danks|Danks", "Jupp Heynckes|Jupp|Heynckes|Heynkes|Heynckess",
          "Giovanni Trapattoni|Giovani Trapattoni|Giovani Trappatoni|Giovanni Trappatoni|Trappatoni|Trapatoni",
        ],
        // Barcelona and Bayern: Philippe Coutinho spelled right (only "Phillipe" was in).
        "wd-both-Q7156-Q15789": ["Phillipe Coutinho|Philippe Coutinho|Countinho|Coutin"],
        // Barcelona and Chelsea.
        "wd-both-Q7156-Q9616": [
          "Marcos Alonso|Alonso|Marcus Alonso|Marco Alonso", "João Félix|Joao Felix|Felix|Jao Felix|Joa Felix|Joao Feliz",
          "Pierre-Emerick Aubameyang|Aubameyang|Auba|Aubamyang|Aubamayang|Aubameyan",
          "Marc Cucurella|Cucurella|Cucurela|Cucrella|Cucurila", "Marc Guiu|Guiu|Marc Giu",
        ],
        // Benfica and West Ham: Morato (Benfica 2019–24, West Ham on loan since Sept 2026).
        "ul-both-Q131499-Q18747": ["Morato|Felipe Rodrigues da Silva"],
        // Colombia internationals at Real Madrid: Linda Caicedo (Real Madrid Femenino).
        "ul-intl-Q212564-Q8682": ["Linda Caicedo"],
        // Newcastle and Marseille: Chancel Mbemba (Newcastle 2015–18, Marseille 2022–25).
        "ul-both-Q18716-Q132885": ["Chancel Mbemba|Mbemba"],
        // Barcelona and Juventus: spellings of answers added on 5 Nov.
        "wd-both-Q7156-Q1422": [
          "Arthur|Arthur Melo|Artur|Artur Melo|Melo", "Vidal|Arturo Vidal|Arturo",
          "Szczesny|Wojciech Szczęsny|Szczęsny|Szceszny|Scezny|Sczesny|Szcezny|Szesney",
        ],
        // Serie A winners: Inter's old names, Lazio's long name.
        "wd-champions-Q15804": ["Inter Milan|Internazionale|Ambrosiana|Ambrosiana-Inter|Ambrosiana Inter", "SS Lazio|Lazio Roma|Lazio Rom"],
      };
      await syncGenerated(); // the harvested (wd-) questions must be compiled before getQuestion can find them
      let total = 0;
      for (const [id, lines] of Object.entries(ADD)) {
        if (!getQuestion(id)) { console.warn(`[rabona] report fix: question ${id} not found, skipped`); continue; }
        total += (await addAnswers(id, lines)).remarked;
      }
      // "Lewandowski"/"Coutinho" asked "Which one do you mean?" (two entries each); players who closed it were marked wrong.
      total += await remarkAnswers("wd-both-Q7156-Q15789");
      const resolved = await mutate((db) => {
        let n = 0;
        for (const r of Object.values(db.reports)) {
          if (r.status !== "open" || r.createdAt > 1794057923689) continue;
          r.status = "resolved"; r.resolvedAt = Date.now(); r.resolvedBy = "auto: report review 7 Nov 2026"; n++;
        }
        return n;
      });
      console.log(`[rabona] report fix: ${total} answers re-marked correct, ${resolved} reports resolved`);
    },
  },
  {
    // 8 Nov 2026 (game #312), checked the day before: famous right answers the harvested lists missed. If this runs
    // after the game has started, answers already given are re-marked too.
    id: "2026-11-08-daily-check",
    run: async () => {
      const ADD: Record<string, string[]> = {
        // Barcelona and Manchester United: Memphis (Man Utd 2015–17, Barça 2021–23), Alexis (Barça 2011–14, Man Utd
        // 2018–20), Rashford (Barça on loan 2025–26).
        "wd-both-Q7156-Q18656": ["Memphis Depay|Memphis|Depay", "Alexis Sánchez|Alexis Sanchez|Alexis|Sanchez", "Marcus Rashford|Rashford"],
        // Barcelona and Liverpool: Suárez and Coutinho (both Liverpool, then Barça).
        "wd-both-Q7156-Q1130849": ["Luis Suárez|Luis Suarez|Suarez|Suárez", "Philippe Coutinho|Coutinho|Phillipe Coutinho|Countinho"],
        // Colombia internationals at Santos: Alfredo Morelos (Santos 2023–25).
        "ul-intl-Q212564-Q80955": ["Alfredo Morelos|Morelos"],
      };
      await syncGenerated();
      let total = 0;
      for (const [id, lines] of Object.entries(ADD)) {
        if (!getQuestion(id)) { console.warn(`[rabona] daily check: question ${id} not found, skipped`); continue; }
        total += (await addAnswers(id, lines)).remarked;
      }
      console.log(`[rabona] 8 Nov daily check: answers added, ${total} answers re-marked correct`);
    },
  },
  {
    // 7 Nov 2026: "Milan Borjan|Milan Borijan" was added to Barcelona & Juventus (Q5) instead of the Red Star
    // goalkeepers question (Q1), so "Milan Borijan" and "Borijan" on Q1 stayed wrong. Move it and re-mark Q1.
    id: "2026-11-07-borjan",
    run: async () => {
      await mutate((db) => {
        const juve = db.extraAnswers["wd-both-Q7156-Q1422"];
        if (juve) db.extraAnswers["wd-both-Q7156-Q1422"] = juve.filter((a) => !/borjan|borijan/i.test(a));
      });
      await syncGenerated();
      const { remarked } = await addAnswers("ul-gk-Q173009", ["Milan Borjan|Milan Borijan|Borijan|Borjan"]);
      console.log(`[rabona] Borjan fix: ${remarked} answers re-marked correct`);
    },
  },
  {
    // 7 Nov 2026, Q5 (Barcelona & Juventus): the owner's call. Everyone who wrote Arthur, or a misspelling of it,
    // gets the point, including an "Arthur" sent just after the timer ran out ("Arther", "Artue", "arthur lima").
    id: "2026-11-07-arthur",
    run: async () => {
      const day = "2026-11-07", id = "wd-both-Q7156-Q1422";
      await syncGenerated();
      const q = getQuestion(id);
      const arthur = q?.answers.find((a) => a.display === "Arthur");
      if (!q || !arthur) { console.warn("[rabona] Arthur fix: question or answer not found, skipped"); return; }
      const given = await mutate((db) => {
        const index = db.challenges[day]?.questionIds.indexOf(id) ?? -1;
        if (index < 0) return 0;
        let n = 0;
        for (const play of Object.values(db.plays[day] ?? {})) {
          const a = play.answers[index];
          if (!a || a.key || !a.raw) continue;
          const raw = normalize(a.raw);
          const m = matchAnswer(q, a.raw); // typos allowed: "Arther" → Arthur
          const isArthur = m?.key === arthur.key || /^(arthur|arther|artue|artur)( |$)/.test(raw);
          if (!isArthur) continue;
          a.key = arthur.key;
          a.display = arthur.display;
          a.rarity = scoreFixed(q, arthur.key, db.tierOverrides).rarity;
          a.timedOut = false;
          n++;
        }
        touchPlayDays([day]);
        return n;
      });
      console.log(`[rabona] Arthur fix: ${given} players given their point`);
    },
  },
  {
    // 9 Nov 2026: the 24 reports on game #312 (8 Nov), fact-checked, and every wrong answer that day checked too.
    // Barcelona & Liverpool missed Ronald Araújo (on loan at Liverpool from Barcelona since Aug 2026) and Arthur Melo
    // (on loan at Liverpool in 2022–23); Colombia internationals at Santos missed Jonathan Copete (Santos 2016–17 and
    // 2020, 2 caps) and Stiven Mendoza (Santos 2023, 2 caps). Re-marks that day's answers and resolves those reports.
    id: "2026-11-09-reports-8nov",
    run: async () => {
      const ADD: Record<string, string[]> = {
        "wd-both-Q7156-Q1130849": ["Ronald Araújo|Ronald Araujo|Araujo|Araújo|Arajuo|Aurujo|Aruajo", "Arthur Melo|Arthur|Artur|Artur Melo|Melo|Arthur Mello"],
        "ul-intl-Q212564-Q80955": ["Jonathan Copete|Copete", "Stiven Mendoza|Mendoza|Steven Mendoza"],
      };
      await syncGenerated();
      let total = 0;
      for (const [id, lines] of Object.entries(ADD)) {
        if (!getQuestion(id)) { console.warn(`[rabona] 8 Nov fix: question ${id} not found, skipped`); continue; }
        total += (await addAnswers(id, lines)).remarked;
      }
      const resolved = await mutate((db) => {
        let n = 0;
        for (const r of Object.values(db.reports)) {
          if (r.status !== "open" || r.date !== "2026-11-08" || r.createdAt > 1794178354647) continue;
          r.status = "resolved"; r.resolvedAt = Date.now(); r.resolvedBy = "auto: report review 9 Nov 2026"; n++;
        }
        return n;
      });
      console.log(`[rabona] 8 Nov fix: ${total} answers re-marked correct, ${resolved} reports resolved`);
    },
  },
  {
    // 9 Nov 2026: hand-checked corrections (kb/corrections.ts and the hand-written bank) for the daily questions of
    // 9–22 Nov. Today's Ajax & Fulham question gained Kenny Tete and Calvin Bassey while it was being played:
    // re-mark every corrected question that has already been a daily question.
    id: "2026-11-09-corrections",
    run: async () => {
      const used = await read((db) => new Set(Object.values(db.challenges).flatMap((c) => c.questionIds)));
      let total = 0;
      for (const id of Object.keys(CORRECTIONS)) if (used.has(id)) total += await remarkAnswers(id);
      console.log(`[rabona] corrections: ${total} answers re-marked correct`);
    },
  },
  {
    // 9 Nov 2026, step 2 (every answer players typed and got wrong, checked): 4 Nov's Arsenal managers missed Steve
    // Burtenshaw and Don Howe (both in charge in 1986) and short forms players use ("Mikel", "Unai", "Arsene"); Lukaku's
    // clubs missed "West Bromwich"; the Qatar 2022 stadiums missed "Khalifa", "Education", "Al Rayyan", "Container
    // stadium", "Al Wakrah". Only answers matching these names get the point. The Red Star report (Balša Popović, signed
    // but never played for them) is resolved.
    id: "2026-11-09-step2",
    run: async () => {
      const LINES: Record<string, string[]> = {
        "mg-arsenal": ["Mikel Arteta|Mikel", "Unai Emery|Unai", "Arsène Wenger|Arsene|Arsène", "Freddie Ljungberg|Freddie|Freddy|Freddy Ljungberg", "Pat Rice|Pat", "Steve Burtenshaw|Burtenshaw", "Don Howe|Howe"],
        "hi-lukaku-clubs": ["West Bromwich Albion|West Bromwich|West Brom Albion", "Inter|Inter de Milan|Internazionale|Inter Mediolan"],
        "st-qatar-2022": ["Khalifa International Stadium|Khalifa", "Education City Stadium|Education|Education Stadium", "Ahmad bin Ali Stadium|Al Rayyan", "Stadium 974|Container Stadium|Container", "Al Janoub Stadium|Al Wakrah|Al-Wakrah Stadium"],
      };
      let total = 0;
      for (const [id, lines] of Object.entries(LINES)) total += await creditNewAnswers(id, lines);
      const resolved = await mutate((db) => {
        const r = db.reports["7eca4332-d2e8-420f-a369-eb180b3cedf1"];
        if (!r || r.status !== "open") return 0;
        r.status = "resolved"; r.resolvedAt = Date.now(); r.resolvedBy = "auto: report review 9 Nov 2026"; return 1;
      });
      console.log(`[rabona] step 2: ${total} answers given their point, ${resolved} report resolved`);
    },
  },
  {
    // Step 3 of the question check: names added to the hand-written questions. Only pl-five-ucl has been a daily
    // question so far (2 Nov); nobody typed the new names then, but this gives the point to anyone who did.
    id: "2026-11-09-step3",
    run: async () => {
      const n = await creditNewAnswers("pl-five-ucl", ["Rafael Lesmes|Lesmes", "Marquitos|Marcos Alonso Imaz", "José María Zárraga|Jose Maria Zarraga|Zárraga|Zarraga", "Juan Alonso"]);
      console.log(`[rabona] step 3: ${n} answers given their point`);
    },
  },
  {
    // Step 4 of the question check (Wikidata banks): goalkeepers missing from the club lists get their point, and
    // answers saved under a vandalized name ("Valentín morón" for Lucas Paquetá) show the real one.
    id: "2026-11-09-step4",
    run: async () => {
      let credited = 0;
      for (const [id, fix] of Object.entries(CORRECTIONS)) {
        if (id.startsWith("ul-gk-") && fix.add?.length) credited += await creditNewAnswers(id, fix.add);
      }
      const renamed = await renameVandalized();
      console.log(`[rabona] step 4: ${credited} answers given their point, ${renamed} answers renamed`);
    },
  },
  {
    // Step 4, second pass: more vandalized names found ("Juan Mata Pata", "Marc Hagit Cucurella"…).
    id: "2026-11-09-step4b",
    run: async () => {
      console.log(`[rabona] step 4b: ${await renameVandalized()} answers renamed`);
    },
  },
  {
    // 11 Nov 2026: answers in the players' languages. Country names in Spanish, French, Portuguese and Arabic
    // ("Alemania", "Allemagne", "ألمانيا"), clubs and players by their names there (Bayern Múnich, إشبيلية, تشافي) and
    // Arabic spellings the old matching missed are accepted now (kb/names-i18n.ts, kb/arabic.ts). Give the point to
    // every past daily answer that was wrong only because of that: typed in Arabic script, or typed as a translated
    // name. Nothing else is re-marked (loose word matches stay wrong) and nothing is taken away.
    id: "2026-11-11-languages",
    run: async () => {
      const days = await read((db) => Object.keys(db.plays));
      await loadChallenges(days);
      const n = await mutate((db) => {
        let fixed = 0;
        const touched: string[] = [];
        for (const d of days) {
          const qs = questionsFor(d);
          let any = false;
          for (const play of Object.values(db.plays[d] ?? {})) play.answers.forEach((a, i) => {
            const q = qs[i];
            if (!q || !a || a.key || a.timedOut || !a.raw) return;
            if (!hasArabic(a.raw) && !isTranslatedName(q, a.raw)) return;
            const m = matchAnswer(q, a.raw, { typos: false });
            if (!m) return;
            a.key = m.key; a.display = m.display; a.rarity = scoreFixed(q, m.key, db.tierOverrides).rarity;
            fixed++; any = true;
          });
          if (any) touched.push(d);
        }
        touchPlayDays(touched);
        return fixed;
      });
      if (n) (globalThis as { __rabonaBoards?: Map<string, unknown> }).__rabonaBoards?.clear();
      console.log(`[rabona] languages: ${n} past answers in the players' languages given their point`);
    },
  },
  {
    // 14 Nov 2026: tiers for added answers. An answer added later (admin, Common misses, corrections.ts) had no
    // familiarity, so it came out rarer than every listed answer: Jorrel Hato (a Chelsea regular) and Bixente Lizarazu
    // were One in a Million, Beckenbauer Legendary. And names of answers already there ("Pep", "UAE", "الامارات",
    // "Couthino", "Wegner") were separate answers with tiers of their own. Now (kb/bank.ts mergeExtras,
    // kb/added-views.ts) such names are spellings of the answer they name, and really new answers are measured on
    // Wikipedia like the others. Every daily answer given with an added answer gets its proper tier, up or down (the
    // owner's choice: full correction). Tier overrides set by an admin still win.
    // Also deals with the 8 reports open on 14 Nov, each checked:
    // - "Hato" ×2, Chelsea & Ajax: right (joined Chelsea from Ajax, Aug 2025); an admin had added him, they have the point.
    // - "Paulo Otávio", Brazil international at Wolfsburg: at Wolfsburg 2019–23 but never capped by Brazil: stays wrong.
    // - "Kvaratskhelia" (in Arabic), Georgia international at Spartak Moscow: he played for Lokomotiv and Rubin, never
    //   Spartak: stays wrong.
    // - "Kjærgaard", Denmark international at Lille: joined Lille on 1 Sep 2026 but has no senior Denmark caps (Lille
    //   signed him as an under-21 international): stays wrong.
    // - Barcelona & Tottenham: Pedro Porro never played for Barcelona (Wikidata): removed (corrections.ts WRONG_LINKS
    //   too); answers already given keep their point, as with every removal.
    // - Man Utd & Sporting: Bruno Fernandes was Rare because the question's reference is Cristiano Ronaldo; after
    //   Ronaldo he's the obvious answer: Common, for answers already given too.
    // - Keepy-Uppy doesn't work in full screen on one player's phone: passed on to the owner (Keepy-Uppy is theirs).
    id: "2026-11-14-added-tiers",
    background: true, // asks Wikipedia about every added answer: players mustn't wait for it
    run: async () => {
      await syncGenerated();
      const extras = await read((db) => ({ ...db.extraAnswers }));
      const used = await read((db) => new Set(Object.values(db.challenges).flatMap((c) => c.questionIds)));
      const ids = [...new Set([...Object.keys(extras), ...Object.keys(CORRECTIONS)])].filter((id) => used.has(id));
      await loadChallenges(await read((db) => Object.keys(db.plays)));
      let measured = 0, changed = 0;
      for (const id of ids) {
        measured += await measureAdded(id).catch((e) => { console.error(`[rabona] added tiers: couldn't measure ${id}:`, (e as Error).message); return 0; });
        const q = getQuestion(id);
        if (!q) continue;
        const now = new Set(q.answers.map((a) => a.key));
        const added = new Set([...(extras[id] ?? []), ...(CORRECTIONS[id]?.add ?? [])].map((l) => normalize(l.split("|")[0])));
        // answers saved under an added name, or under a name that is now part of another answer
        changed += await rescoreQuestion(id, (k) => added.has(k) || !now.has(k));
      }
      await removeAnswers("wd-both-Q7156-Q18741", ["Pedro Porro"]).catch((e) => console.error("[rabona] Pedro Porro:", (e as Error).message));
      await mutate((db) => { (db.tierOverrides["ul-both-Q18656-Q75729"] ??= {})["bruno fernandes"] = "common"; });
      changed += await rescoreQuestion("ul-both-Q18656-Q75729", (k) => k === "bruno fernandes");
      const R: Record<string, boolean | null> = {
        "08b569f1-4afc-4f80-9155-a1201a04d8ef": true, "da4d2518-efd2-4344-8a45-3c5c02a7dc55": true, // Hato
        "fca8cd22-9be2-4d4b-aac3-c707fbb905ea": false, // Paulo Otávio
        "aecc388b-b157-4ab6-ba86-0ee6b1035c65": false, // Kvaratskhelia, Spartak Moscow
        "c9ba0fcc-07b8-40e3-9525-dd6eba9e6f20": false, // Kjærgaard, Denmark international
        "6171a4d2-e659-457a-ab59-4f6fc63a4c01": null,  // Pedro Porro removed (the reporter's Emerson Royal was right)
        "c7643e54-9d60-46e0-a3c0-f72314cb259c": null,  // Bruno Fernandes' tier
        "253961d6-b0cd-427a-b00f-c2f27e669629": null,  // Keepy-Uppy full screen
      };
      const resolved = await mutate((db) => {
        let n = 0;
        for (const [rid, correct] of Object.entries(R)) {
          const r = db.reports[rid];
          if (!r || r.status !== "open") continue;
          r.status = "resolved"; r.resolvedAt = Date.now(); r.resolvedBy = "auto: report review 14 Nov 2026";
          if (correct !== null) r.markedCorrect = correct;
          n++;
        }
        return n;
      });
      console.log(`[rabona] added tiers: ${measured} added answers measured, ${changed} answers given re-scored, ${resolved} reports resolved`);
    },
  },
];

/** Show the real name on daily answers saved under a vandalized one (RENAMED). Returns how many changed. */
function renameVandalized(): Promise<number> {
  return mutate((db) => {
    let n = 0;
    const days: string[] = [];
    for (const [d, plays] of Object.entries(db.plays)) {
      let touched = false;
      for (const play of Object.values(plays)) for (const a of play.answers) {
        const real = a?.display ? RENAMED[a.display] : undefined;
        if (!a || !real) continue;
        a.display = real; a.key = normalize(real); n++; touched = true;
      }
      if (touched) days.push(d);
    }
    touchPlayDays(days);
    return n;
  });
}

/**
 * Give the point to daily answers that match one of `lines` (names just accepted, "Canonical|alias|…") and nothing
 * else: the general re-mark also accepts loose word matches ("AC Milano" for Inter), which were rightly marked wrong.
 */
async function creditNewAnswers(id: string, lines: string[]): Promise<number> {
  const q = getQuestion(id);
  if (!q) return 0;
  const only = compile({ id, category: q.category, difficulty: q.difficulty, text: q.text, answers: lines });
  return mutate((db) => {
    let n = 0;
    const days: string[] = [];
    for (const [d, ch] of Object.entries(db.challenges)) {
      const index = ch.questionIds.indexOf(id);
      if (index < 0) continue;
      for (const play of Object.values(db.plays[d] ?? {})) {
        const a = play.answers[index];
        if (!a || a.key || a.timedOut || !a.raw) continue;
        const m = matchAnswer(only, a.raw, { typos: false });
        // exact names and listed spellings only: word-by-word matches let "Pat Nevin" in as Pat Rice
        const full = m && m.how !== "tokens" && q.answers.find((x) => x.display === m.display);
        if (!full) continue;
        a.key = full.key; a.display = full.display; a.rarity = scoreFixed(q, full.key, db.tierOverrides).rarity;
        n++;
      }
      days.push(d);
    }
    touchPlayDays(days);
    return n;
  });
}

// 17 Nov 2026: the day's reports, fact-checked (owner's call on each).
//  · Crystal Palace (15 Nov, English clubs with a UEFA trophy): the reporter typed it after the timer; the owner gives
//    them the point anyway.
//  · "Sheffield Wed" (16 Nov, FA Cup winners) is now a spelling of Sheffield Wednesday: re-mark that question.
//  · DAILY GOLAZO "Del Bosque" (and any surname with "del", "van", "de"…) now counts: re-score the runs.
//  Then resolve those three reports.
FIXES.push({
  id: "2026-11-17-reports",
  run: async () => {
    const PALACE = { day: "2026-11-15", qid: "cl-english-euro", playerId: "12a11e89-9393-4edf-b98b-d38677621a0e" };
    const q = getQuestion(PALACE.qid);
    const palace = q?.answers.find((a) => a.display === "Crystal Palace");
    const given = q && palace ? await mutate((db) => {
      const index = db.challenges[PALACE.day]?.questionIds.indexOf(PALACE.qid) ?? -1;
      const a = index >= 0 ? db.plays[PALACE.day]?.[PALACE.playerId]?.answers[index] : null;
      if (!a || a.key || !/palace/i.test(a.raw)) return 0;
      a.key = palace.key; a.display = palace.display; a.timedOut = false;
      a.rarity = scoreFixed(q, palace.key, db.tierOverrides).rarity;
      touchPlayDays([PALACE.day]);
      return 1;
    }) : 0;
    const { remarked } = await addAnswers("cl-fa-cup-winners", ["Sheffield Wed"]);
    const golazo = await regradeGolazo("mgr-66");
    const resolved = await mutate((db) => {
      let n = 0;
      for (const r of Object.values(db.reports)) {
        if (r.status !== "open") continue;
        const hit = (r.questionId === "cl-english-euro" && /palace/i.test(r.submitted ?? "")) || (r.questionId === "cl-fa-cup-winners" && /sheff/i.test(r.submitted ?? ""))
          || (!r.questionId && /del bosque/i.test(r.message ?? ""));
        if (hit) { r.status = "resolved"; r.resolvedAt = Date.now(); r.resolvedBy = "auto: report review 17 Nov 2026"; n++; }
      }
      return n;
    });
    console.log(`[rabona] 17 Nov reports: Palace ${given}, Sheffield Wed ${remarked} re-marked, GOLAZO ${golazo} answers re-scored, ${resolved} reports resolved`);
  },
});

// 18 Nov 2026: the 10 reports open on 18 Nov, fact-checked:
//  · Right, now added (and every daily answer that typed them gets its point):
//    Nehuén Pérez (Argentina, 3 caps from 2022; Udinese 2021–25), Facundo Medina (Argentina; Marseille since 2025),
//    Darío Benedetto (Argentina; Marseille 2019–22), Jorthy Mokio (Belgium cap v Ukraine, Mar 2025; Ajax since 2024).
//  · "بونوتشي" (Bonucci, AC Milan & Inter): Italian "cc" is said "ch" and wasn't read so in Arabic (kb/arabic.ts);
//    the reporter gets the point for Bonucci.
//  · Stay wrong: Sven Botman (no first-team game for Ajax, only Jong Ajax), Donny van de Beek (never at Newcastle),
//    Maxi López and Ignacio Pussetto (never capped by Argentina), "Havertz" (right name, typed after the clock ran
//    out: 28 s on a 20 s question).
FIXES.push({
  id: "2026-11-18-reports",
  background: true, // the new answers are measured on Wikipedia
  run: async () => {
    await syncGenerated();
    const ADD: Record<string, string[]> = {
      "ul-intl-Q79800-Q2798": ["Nehuén Pérez|Nehuen Perez|Pérez|Perez"],                                  // Argentina & Udinese
      "ul-intl-Q79800-Q132885": ["Facundo Medina|Medina", "Darío Benedetto|Dario Benedetto|Benedetto|Pipa Benedetto"], // Argentina & Marseille
      "ul-intl-Q166776-Q81888": ["Jorthy Mokio|Mokio"],                                                    // Belgium & Ajax
    };
    let remarked = 0;
    for (const [id, lines] of Object.entries(ADD)) {
      if (!getQuestion(id)) { console.warn(`[rabona] 18 Nov reports: question ${id} not found, skipped`); continue; }
      remarked += (await addAnswers(id, lines)).remarked;
    }
    // the Arabic Bonucci: the reporter's own answer (the name also fits Panucci in Arabic, so it asks which one now)
    const BONUCCI = "82bdd62b-96c2-45a5-b5ef-a3d3f3107b52";
    const q = getQuestion("tr-milan-inter");
    const bonucci = q?.answers.find((a) => a.display === "Leonardo Bonucci");
    const given = q && bonucci ? await mutate((db) => {
      const r = db.reports[BONUCCI];
      const index = r ? db.challenges[r.date]?.questionIds.indexOf("tr-milan-inter") ?? -1 : -1;
      const a = r && index >= 0 ? db.plays[r.date]?.[r.playerId]?.answers[index] : null;
      if (!r || !a || a.key || a.timedOut || a.raw !== "بونوتشي") return 0;
      a.key = bonucci.key; a.display = bonucci.display; a.rarity = scoreFixed(q, bonucci.key, db.tierOverrides).rarity;
      touchPlayDays([r.date]);
      return 1;
    }) : 0;
    const R: Record<string, boolean> = {
      "82bdd62b-96c2-45a5-b5ef-a3d3f3107b52": true,  // Bonucci (Arabic)
      "000bb932-88e1-489c-abe1-313e9c90130c": false, // Botman, Ajax & Newcastle
      "19c28bf2-d159-4016-a943-54c95ebfa6d1": false, // Maxi López, Argentina & Udinese
      "27e5f2cc-db12-4fc2-8e3b-448e2aaf8973": true,  // Nehuén Pérez, Argentina & Udinese
      "2e8346ef-4aff-48bf-9d9e-92174b858ed6": false, // Van de Beek, Ajax & Newcastle
      "726ce157-96c9-40b1-b8c8-8143ea8e7d60": false, // Pussetto, Argentina & Udinese
      "ccd99bf6-e93e-4313-9c6a-95887fcc8aa3": true,  // Medina, Argentina & Marseille
      "46b77795-a450-4ccf-95e7-bfb56fc96280": true,  // Mokio, Belgium & Ajax
      "3458a2de-a5d6-44db-9620-cfaa18d20365": false, // Havertz, typed after the clock
      "7fe37521-605f-4676-bb5a-5df6a53344ce": true,  // Benedetto, Argentina & Marseille
    };
    const resolved = await mutate((db) => {
      let n = 0;
      for (const [rid, correct] of Object.entries(R)) {
        const r = db.reports[rid];
        if (!r || r.status !== "open") continue;
        r.status = "resolved"; r.resolvedAt = Date.now(); r.resolvedBy = "auto: report review 18 Nov 2026"; r.markedCorrect = correct;
        n++;
      }
      return n;
    });
    if (remarked || given) (globalThis as { __rabonaBoards?: Map<string, unknown> }).__rabonaBoards?.clear();
    console.log(`[rabona] 18 Nov reports: ${remarked} answers re-marked, Bonucci ${given}, ${resolved} reports resolved`);
  },
});

// 23 Nov 2026: the 10 reports open on 23 Nov, fact-checked:
//  · Right, now added (and every daily answer that typed them gets its point):
//    Pablo Marí (Arsenal 2020–23; Fiorentina from Jan 2025), Ridle Baku (Wolfsburg 2020–25; RB Leipzig from Jan 2025),
//    Daniel Batz (goalkeeper, Gladbach from summer 2026), Tommaso Martinelli (goalkeeper, Sampdoria on loan from
//    Jan 2026), Nicolas Anelka (Real Madrid 1999–2000; Juventus on loan in 2013), Dro Fernández (Barcelona first team
//    2025–26; PSG from Jan 2026, three reports).
//  · DAILY GOLAZO "How many feet must remain on the ground when a player takes a throw-in?": "two" means the same as
//    "Both" (golazo-questions.json law-13 alt); every run that typed it is re-scored.
//  · Stays wrong: Andrés Solano (Atlético Madrid, but only Colombia U-23 caps, never a senior international).
FIXES.push({
  id: "2026-11-23-reports",
  background: true, // the new answers are measured on Wikipedia
  run: async () => {
    await syncGenerated();
    const ADD: Record<string, string[]> = {
      "ul-both-Q9617-Q2052": ["Pablo Marí|Pablo Mari|Marí|Mari"],                                  // Arsenal & Fiorentina
      "ul-both-Q101859-Q702455": ["Ridle Baku|Bote Baku|Baku"],                                    // Wolfsburg & Leipzig
      "ul-gk-Q101959": ["Daniel Batz|Batz"],                                                       // Gladbach goalkeeper
      "ul-gk-Q1457": ["Tommaso Martinelli|Martinelli"],                                            // Sampdoria goalkeeper
      "tr-juve-real": ["Nicolas Anelka|Anelka"],                                                   // Juventus & Real Madrid
      "wd-both-Q7156-Q483020": ["Dro Fernández|Dro Fernandez|Dro|Pedro Fernández|Pedro Fernandez"], // Barcelona & PSG
    };
    let remarked = 0;
    for (const [id, lines] of Object.entries(ADD)) {
      if (!getQuestion(id)) { console.warn(`[rabona] 23 Nov reports: question ${id} not found, skipped`); continue; }
      remarked += (await addAnswers(id, lines)).remarked;
    }
    const golazo = await regradeGolazo("law-13");
    const R: Record<string, boolean> = {
      "163afa72-cf5c-4c70-b188-d8904077d9cd": true,  // Pablo Marí, Arsenal & Fiorentina
      "8b53749b-f021-4d2e-a4ec-2a649ce57c33": true,  // GOLAZO throw-in "two"
      "86dcec00-00ea-49f9-b5f1-0eee0634d975": true,  // Baku, Wolfsburg & Leipzig
      "05b168ef-a832-4497-ab7b-70863ca8ffb1": false, // Andrés Solano, Colombia U-23 only
      "e6d1ff05-4073-4ef2-8fa9-ae777ec12261": true,  // Batz, Gladbach goalkeeper
      "3eefe1f1-06a3-408a-b7b0-39556de8c5d4": true,  // Martinelli, Sampdoria goalkeeper
      "b2696e50-e541-4022-8351-f6ca6b08303b": true,  // Anelka, Juventus & Real Madrid
      "392daefd-21d2-4e99-b20f-aa8c36457172": true,  // Dro, Barcelona & PSG
      "66ebc121-47f9-45c3-880b-6a55cc8c18fe": true,  // Dro Fernández, Barcelona & PSG
      "c4a741f2-169c-4c4b-a8a0-f01219a2ac3c": true,  // Dro, Barcelona & PSG
    };
    const resolved = await mutate((db) => {
      let n = 0;
      for (const [rid, correct] of Object.entries(R)) {
        const r = db.reports[rid];
        if (!r || r.status !== "open") continue;
        r.status = "resolved"; r.resolvedAt = Date.now(); r.resolvedBy = "auto: report review 23 Nov 2026";
        if (r.index !== null) r.markedCorrect = correct;
        n++;
      }
      return n;
    });
    if (remarked) (globalThis as { __rabonaBoards?: Map<string, unknown> }).__rabonaBoards?.clear();
    console.log(`[rabona] 23 Nov reports: ${remarked} answers re-marked, GOLAZO ${golazo} answers re-scored, ${resolved} reports resolved`);
  },
});

// 30 Nov 2026: the 43 reports open on 30 Nov (23–30 Nov), fact-checked:
//  · Right, now added (and every daily answer that typed them gets its point): Omar Alderete (Paraguay, Valencia
//    2021–22), Rúben Vinagre (Wolves 2017–22, Sporting from 2022), Jesper Karlsson (Sweden, Bologna from 2023),
//    Jovane Cabral (Sporting; Lazio on loan in 2022), Jesper Karlström (Sweden, Udinese from 2024), Rafael Camacho
//    (Liverpool 2018–19, Sporting from 2019), Alejandro "Papu" Gómez (Argentina, Atalanta 2014–21; 12 reports),
//    Francesco Bardi (Bologna keeper 2021–23), Yann Bisseck (Inter; Germany debut March 2025; 7 reports), Alex
//    Manninger (Arsenal; Fiorentina on loan 2001–02), the "Sneidjer" spelling of Sneijder.
//  · Already right by now, answers re-marked: Nico González (Atlético & Fiorentina), "امرابط" (Amrabat, Al Nassr),
//    "الديرفايلرد" (Alderweireld, Arabic name added), "olimpyk" (Kyiv's Olimpiyskiy hosted the Euro 2012 final).
//  · DAILY GOLAZO: "Nottingham" counts for Nottingham Forest (ucl-45, club-50); runs that typed it are re-scored.
//  · Stay wrong: Ferran Torres (never PSG or Villarreal), Omari Hutchinson (Milan on loan, but England U21 only, no
//    senior cap), José Luis Palomino (called up by Argentina in 2021, never played), Sebastián Saja (never at
//    Bologna), Daniele Padelli and Giovanni Leoni (called up, no senior Italy cap), Carlos Vinícius (never capped by
//    Brazil), Claudio Caniggia (never Real Madrid or Napoli).
FIXES.push({
  id: "2026-11-30-reports",
  background: true, // the new answers are measured on Wikipedia
  run: async () => {
    await syncGenerated();
    const ADD: Record<string, string[]> = {
      "ul-intl-Q172020-Q10333": ["Omar Alderete|Alderete"],                                                      // Paraguay, Valencia
      "ul-both-Q19500-Q75729": ["Rúben Vinagre|Ruben Vinagre|Vinagre"],                                          // Wolves & Sporting
      "ul-intl-Q160826-Q1893": ["Jesper Karlsson|Karlsson|Karlson"],                                             // Sweden, Bologna
      "ul-both-Q2609-Q75729": ["Jovane Cabral|Jovane|Cabral"],                                                   // Lazio & Sporting
      "ul-intl-Q160826-Q2798": ["Jesper Karlström|Jesper Karlstrom|Karlström|Karlstrom"],                        // Sweden, Udinese
      "ul-both-Q1130849-Q75729": ["Rafael Camacho|Camacho"],                                                     // Liverpool & Sporting
      "ul-intl-Q79800-Q1886": ["Alejandro Gómez|Alejandro Gomez|Papu Gómez|Papu Gomez|Papu|El Papu|Gómez|Gomez|Gomes|Papu Gomes"], // Argentina, Atalanta
      "ul-gk-Q1893": ["Francesco Bardi|Bardi"],                                                                  // Bologna goalkeeper
      "wd-both-Q8682-Q631": ["Wesley Sneijder|Sneidjer|Sneider|Snijder"],                                        // Real Madrid & Inter
      "ul-intl-Q43310-Q631": ["Yann Aurel Bisseck|Yann Bisseck|Bisseck"],                                        // Germany, Inter
      "ul-both-Q9617-Q2052": ["Alex Manninger|Alexander Manninger|Manninger"],                                   // Arsenal & Fiorentina
    };
    let remarked = 0;
    for (const [id, lines] of Object.entries(ADD)) {
      if (!getQuestion(id)) { console.warn(`[rabona] 30 Nov reports: question ${id} not found, skipped`); continue; }
      remarked += (await addAnswers(id, lines)).remarked;
    }
    for (const id of ["ul-both-Q8701-Q2052", "ul-intl-Q207337-Q482764", "ul-both-Q8701-Q81888", "st-euro-final-venues"]) remarked += await remarkAnswers(id);
    const golazo = (await regradeGolazo("ucl-45")) + (await regradeGolazo("club-50"));
    // the reviewed reports; the ones that stay wrong (Ferran Torres, Hutchinson ×3, Palomino, Saja, Padelli, Leoni,
    // Carlos Vinícius, Caniggia) keep their answer marked wrong
    const REVIEWED = "99c0b6f3-1445-4f3b-8bc2-80034e326710 c303e18e-f785-4ba2-8a3e-4b8caa74af60 cb8752b7-17a3-4d56-b812-8fcb867d07f5 d101e74f-3017-4d3c-8f9d-c3a5086cb6a5 582d7800-a1da-4a20-9e8d-d3f7328ccb5a 7199c112-c44f-4bf1-a443-740be5ad97a0 603d757c-3d7f-4bdc-bd85-e329caad6f87 11f1b9b1-b0a1-4de3-b98a-4f04b77ecca1 67776f42-f6eb-4999-b0d9-6842d534e126 aa1759ff-281a-4c10-8c9b-5a4a14519385 cfa4ef03-fb4d-49bf-a607-c387d3bb2588 2be641c4-c784-4730-a8b4-f922efaedf5c f133aa0c-3b5a-40e0-908a-cbb754b2bf24 09c8f4a0-dd72-41dc-8efc-e197906216af 285b480f-4ded-4771-925d-b0bd2f096317 a961017b-7c4e-43d9-a831-12e6a52ec837 08ca750b-4ae9-457c-9928-5a0250893dd3 d3ba178e-04ac-47f2-aa47-ceef7b3f4a11 4c4ca502-f0aa-423e-885f-1c97448266c4 75013fb3-5211-43d3-9d00-87810b9773c2 da2c3300-a6d4-4d3b-a3be-22ae065177d1 e234644b-6680-47d2-b82c-a52c5da14a39 4120b8ae-5345-4134-93ac-af9f520ee965 84997606-41a7-4fe6-bd20-76f317234bf2 a58dbb97-6c25-48b0-97e3-c871de5d787d 72fe760a-5992-4f24-822e-4ba6bb0c2f27 a977e3b5-4b2b-43a2-9e54-e916745ea026 3789332a-c887-4a2d-b498-13c98f064957 cc7cbabe-afac-40e4-b749-bb818847e8d4 ef38b7d0-df4b-4592-b8db-0c9db74b0cd7 8014fc45-d3fc-4d2b-8830-b049eb1fa65e ed6341ca-c412-432c-9610-ba945a80366a bebd7e38-d037-4147-b2f9-c4c25cc90ab0 4ad28443-d09d-4d80-bdc0-89dbc4ff5d12 63c2e7ba-cb78-4fec-a030-75375e9059fe a4cb51d0-deb7-496a-9bb0-806eed421030 681712bb-b5ca-43f0-ab8e-291399ef15bd bd52dee8-1cec-4a9b-9709-a59bcecefc1d 38fad9a3-ab7a-4c9e-b1da-d9af916de762 64c446ac-1807-4375-a686-00fa20154867 17ea75f9-6db8-4bc7-89bf-beb241d7390b 22c32810-a7b8-4ec9-81e8-79846728a3a6 5230c2e5-3e63-4b11-8095-b13ff270cf28 d8a70016-0b44-4d9e-858b-726a44bbaa9c 0016c95f-b7b7-49e8-ae73-7557b55a1df9".split(" ");
    const WRONG = new Set("cb8752b7-17a3-4d56-b812-8fcb867d07f5 cfa4ef03-fb4d-49bf-a607-c387d3bb2588 09c8f4a0-dd72-41dc-8efc-e197906216af a961017b-7c4e-43d9-a831-12e6a52ec837 4c4ca502-f0aa-423e-885f-1c97448266c4 285b480f-4ded-4771-925d-b0bd2f096317 84997606-41a7-4fe6-bd20-76f317234bf2 8014fc45-d3fc-4d2b-8830-b049eb1fa65e a4cb51d0-deb7-496a-9bb0-806eed421030 a977e3b5-4b2b-43a2-9e54-e916745ea026".split(" "));
    const resolved = await mutate((db) => {
      let n = 0;
      for (const rid of REVIEWED) {
        const r = db.reports[rid];
        if (!r || r.status !== "open") continue;
        r.status = "resolved"; r.resolvedAt = Date.now(); r.resolvedBy = "auto: report review 30 Nov 2026";
        if (r.index !== null) r.markedCorrect = !WRONG.has(rid);
        n++;
      }
      return n;
    });
    if (remarked) (globalThis as { __rabonaBoards?: Map<string, unknown> }).__rabonaBoards?.clear();
    console.log(`[rabona] 30 Nov reports: ${remarked} answers re-marked, GOLAZO ${golazo} answers re-scored, ${resolved} reports resolved`);
  },
});

const RUN = globalThis as { __rabonaFixes?: Promise<void>; __rabonaSlowFixes?: Promise<void> };
export function applyDataFixes(): Promise<void> {
  RUN.__rabonaFixes ??= (async () => {
    const done = new Set(await read((db) => db.fixes ?? []));
    for (const f of FIXES) {
      if (done.has(f.id) || f.background) continue;
      await f.run();
      await mutate((db) => { (db.fixes ??= []).push(f.id); });
    }
    // the slow ones after, not waited for; recorded when each finishes, tried again on a later request if one fails
    const later = FIXES.filter((f) => f.background && !done.has(f.id));
    if (later.length) RUN.__rabonaSlowFixes ??= (async () => {
      for (const f of later) {
        await f.run();
        await mutate((db) => { if (!db.fixes?.includes(f.id)) (db.fixes ??= []).push(f.id); });
      }
    })().catch((e) => {
      RUN.__rabonaSlowFixes = undefined; RUN.__rabonaFixes = undefined;
      console.error("[rabona] background data fix failed:", e);
    });
  })().catch((e) => {
    RUN.__rabonaFixes = undefined; // try again on the next request
    console.error("[rabona] data fix failed:", e);
  });
  return RUN.__rabonaFixes;
}
