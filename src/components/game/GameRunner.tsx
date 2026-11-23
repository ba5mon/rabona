"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { Confetti } from "@/components/game/Confetti";
import { ArcadeScene, shotDuration, type Outcome, type Shot } from "@/components/game/ArcadeScene";
import { RarityReel } from "@/components/game/RarityReel";
import { RarityStrip } from "@/components/Rarity";
import { api, ApiError } from "@/lib/api";
import { isMuted, setMuted, sfx, unlockAudio } from "@/lib/sfx";
import {
  CATEGORY_LABELS, KIT_COLORS, QUESTIONS_PER_DAY, TIER_BY_ID, decodeAvatar,
  type AnswerReveal, type AnswerSuggestion, type Category, type DailyInfo, type ProfilePayload, type RarityId, type ServedQuestion, type UnlimitedInfo,
} from "@/lib/shared";
import { T } from "@/components/T";
import { useT } from "@/components/I18n";

export type GameMode = "daily" | "unlimited";

type Slot = RarityId | "wrong" | "pending" | "answered";
type Phase =
  | { kind: "loading" }
  | { kind: "error"; message: string }
  | { kind: "intro"; daily: DailyInfo }
  | { kind: "intro-unlimited"; info: UnlimitedInfo }
  | { kind: "question"; q: ServedQuestion; deadline: number }
  | { kind: "checking"; q: ServedQuestion; submitted: string }
  | { kind: "confirm"; q: ServedQuestion; s: AnswerSuggestion }
  | { kind: "reveal"; q: ServedQuestion; r: AnswerReveal; stage: "flight" | "result"; flightMs: number };

const kitFor = (avatar: string): [string, string] => KIT_COLORS[decodeAvatar(avatar).color];

const AUTO_ADVANCE_MS = 6500;
const VAR_MS = 800;
const CONFETTI: Record<RarityId, number> = { common: 0, unusual: 10, rare: 22, very_rare: 36, legendary: 60, one_in_a_million: 96 };
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Shot clock: 25 pixel blocks that drain, with a ticking sound in the last five seconds. */
export function ShotClock({ deadline, duration }: { deadline: number; duration: number }) {
  // Only the whole seconds are shown, so only they are kept in state: setting the exact time every frame re-rendered
  // the page 60 times a second, and slow phones hit React's "Maximum update depth exceeded" (Sentry RABONA-T).
  const [secs, setSecs] = useState(Math.ceil(duration / 1000));
  const lastTick = useRef<number | null>(null);
  useEffect(() => {
    let raf = 0;
    const tick = () => {
      const l = Math.max(0, deadline - Date.now());
      const s = Math.ceil(l / 1000);
      setSecs(s); // the same number again doesn't re-render
      if (s <= 5 && s > 0 && lastTick.current !== s) {
        lastTick.current = s;
        sfx.tick(s === 1 ? 1300 : 950, 0.04);
      }
      if (l > 0) raf = requestAnimationFrame(tick);
    };
    tick();
    return () => cancelAnimationFrame(raf);
  }, [deadline]);
  const blocks = Math.round(duration / 1000);
  const color = secs <= 5 ? "var(--danger)" : secs <= 10 ? "var(--gold)" : "var(--pitch)";
  return (
    <div className="flex items-center gap-3" role="timer" aria-label={`${secs} seconds left`}>
      <div className="flex flex-1 gap-[3px]">
        {Array.from({ length: blocks }, (_, i) => (
          <span key={i} className="h-3 flex-1 border-2 border-edge" style={{ background: i < secs ? color : "#0b0822" }} />
        ))}
      </div>
      <span className={`scoreboard w-10 text-right text-4xl leading-none ${secs <= 5 && secs > 0 ? "timer-danger" : ""}`} style={{ color }}>{secs}</span>
    </div>
  );
}

/** Types the question out like a game dialog box. */
export function Typewriter({ text }: { text: string }) {
  const [n, setN] = useState(0);
  useEffect(() => {
    setN(0);
    let i = 0;
    const t = setInterval(() => {
      i += 2;
      setN(i);
      if (i % 6 === 0) sfx.tick(620, 0.012);
      if (i >= text.length) clearInterval(t);
    }, 16);
    return () => clearInterval(t);
  }, [text]);
  return (
    <span aria-label={text}>
      <span aria-hidden>{text.slice(0, n)}</span>
      <span aria-hidden className="invisible">{text.slice(n)}</span>
    </span>
  );
}

export function CountUp({ to, from = 0, ms = 700 }: { to: number; from?: number; ms?: number }) {
  const [v, setV] = useState(from);
  useEffect(() => {
    const start = performance.now();
    let raf = 0;
    const step = (t: number) => {
      const p = Math.min(1, (t - start) / ms);
      setV(Math.round(from + (to - from) * (1 - Math.pow(1 - p, 3))));
      if (p < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [to, from, ms]);
  return <>{v}</>;
}

export function MuteButton() {
  const tr = useT();
  const [m, setM] = useState(false);
  useEffect(() => setM(isMuted()), []);
  return (
    <button type="button" onClick={() => { unlockAudio(); setMuted(!m); setM(!m); }}
      className="pixel grid size-9 place-items-center border-4 border-edge bg-card-2 text-[11px] text-muted hover:text-chalk"
      aria-label={tr(m ? "Unmute sound" : "Mute sound")} title={tr(m ? "Sound off" : "Sound on")}>
      {m ? "×" : "♪"}
    </button>
  );
}

export function GameRunner({ mode, unlimited }: { mode: GameMode; unlimited?: UnlimitedInfo }) {
  const tr = useT();
  const router = useRouter();
  const [phase, setPhase] = useState<Phase>({ kind: "loading" });
  const [slots, setSlots] = useState<Slot[]>(Array(QUESTIONS_PER_DAY).fill("pending"));
  const [answer, setAnswer] = useState("");
  const [busy, setBusy] = useState(false);
  const [total, setTotal] = useState(0);
  const [shot, setShot] = useState<Shot | null>(null);
  const [goals, setGoals] = useState(0);
  const [kit, setKit] = useState<[string, string]>(KIT_COLORS[0]);
  const [advanceAt, setAdvanceAt] = useState<number | null>(null);
  const [flash, setFlash] = useState<{ id: number; color: string } | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const submittedRef = useRef(false);
  const totalRef = useRef(0);
  const eventId = useRef(1);
  const [category, setCategory] = useState<Category | null>(null);
  const isDaily = mode === "daily";
  // The challenge date this game belongs to (a game started before the reset keeps its date).
  const gameDate = useRef<string | null>(null);
  const resultsHref = () => (gameDate.current ? `/results?date=${gameDate.current}` : "/results");

  const fail = (e: unknown) => {
    if (e instanceof ApiError && (e.status === 402 || e.status === 401) && !isDaily) return window.location.reload(); // lost access: back to the paywall
    setPhase({ kind: "error", message: e instanceof Error ? e.message : "Something went wrong." });
  };

  useEffect(() => {
    if (!isDaily) {
      if (!unlimited) return;
      setSlots(Array(QUESTIONS_PER_DAY).fill("pending").map((x, i) => (i < unlimited.setIndex ? "answered" : x)));
      totalRef.current = unlimited.setPoints;
      setTotal(unlimited.setPoints);
      setGoals(unlimited.setGoals);
      api<ProfilePayload>("/api/profile").then((p) => setKit(kitFor(p.player.avatar))).catch(() => null);
      setPhase({ kind: "intro-unlimited", info: unlimited });
      return;
    }
    api<DailyInfo>("/api/daily")
      .then((daily) => {
        gameDate.current = daily.date;
        if (daily.status === "completed") return router.replace(resultsHref());
        setSlots((s) => s.map((x, i) => (i < daily.answeredCount ? "answered" : x)));
        totalRef.current = daily.scoreSoFar;
        setTotal(daily.scoreSoFar);
        setGoals(daily.goalsSoFar);
        setKit(kitFor(daily.player.avatar));
        setPhase({ kind: "intro", daily });
      })
      .catch(fail);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [router, isDaily, unlimited]);

  const loadNext = useCallback(async () => {
    setBusy(true);
    try {
      const res = isDaily
        ? await api<ServedQuestion | { done: true }>("/api/game/next", { method: "POST" })
        : await api<ServedQuestion>("/api/unlimited/next", { method: "POST", json: { category } });
      if ("done" in res) return router.push(resultsHref());
      submittedRef.current = false;
      setAnswer("");
      setAdvanceAt(null);
      if (res.pending) { // back after a reload with a "Did you mean …?" still open
        submittedRef.current = true;
        return setPhase({ kind: "confirm", q: res, s: res.pending });
      }
      setPhase({ kind: "question", q: res, deadline: Date.now() + res.remainingMs });
      setTimeout(() => inputRef.current?.focus(), 30);
    } catch (e) {
      fail(e);
    } finally {
      setBusy(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [router, isDaily, category]);

  /** Unlimited: wipe the pitch and start a fresh set of seven. */
  const newSet = useCallback(() => {
    setSlots(Array(QUESTIONS_PER_DAY).fill("pending"));
    totalRef.current = 0;
    setTotal(0);
    setGoals(0);
    sfx.whistle(1);
    loadNext();
  }, [loadNext]);

  const startGame = () => {
    unlockAudio();
    sfx.whistle(1);
    loadNext();
  };

  /** Take the shot. `confirm` answers a "Did you mean …?" (true: yes, false: no, keep what I typed). */
  const submit = useCallback(async (q: ServedQuestion, text: string, confirm?: boolean | number) => {
    if (confirm === undefined) {
      if (submittedRef.current) return;
      submittedRef.current = true;
    }
    setBusy(true);
    setPhase({ kind: "checking", q, submitted: text });
    try {
      const [res] = await Promise.all([
        isDaily
          ? api<AnswerReveal | AnswerSuggestion>("/api/game/answer", { method: "POST", json: { index: q.index, answer: text, confirm } })
          : api<AnswerReveal | AnswerSuggestion>("/api/unlimited/answer", { method: "POST", json: { answer: text, confirm } }),
        sleep(confirm === undefined ? VAR_MS : 250),
      ]);
      if ("suggestion" in res) {
        sfx.tick(800, 0.05);
        return setPhase({ kind: "confirm", q, s: res });
      }
      const r = res;
      const markSlot = () => setSlots((s) => s.map((x, i) => (i === q.index ? r.rarity ?? "wrong" : x)));
      // Every answer is a shot: rarity picks the finish, a wrong answer gets saved, no answer is a whistle.
      const timedOut = !r.correct && r.timedOut && !r.submitted;
      const outcome: Outcome = r.correct && r.rarity ? r.rarity : timedOut ? "timeout" : "save";
      const flightMs = shotDuration(outcome);
      setShot({ id: eventId.current++, outcome });
      setPhase({ kind: "reveal", q, r, stage: "flight", flightMs });
      await sleep(flightMs);
      totalRef.current += r.points;
      setTotal(totalRef.current);
      if (r.correct) setGoals((g) => g + 1);
      markSlot();
      if (r.rarity === "legendary" || r.rarity === "one_in_a_million") setFlash({ id: Date.now(), color: TIER_BY_ID[r.rarity].color });
      setPhase({ kind: "reveal", q, r, stage: "result", flightMs });
      if (r.done) setTimeout(() => sfx.whistle(isDaily ? 3 : 2, isDaily), 1400);
      else setAdvanceAt(Date.now() + AUTO_ADVANCE_MS);
    } catch (e) {
      if (e instanceof ApiError && e.status === 409) return loadNext(); // already answered elsewhere: move on
      submittedRef.current = false;
      fail(e);
    } finally {
      setBusy(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loadNext, isDaily]);

  // Auto-submit whatever is typed when the clock runs out.
  useEffect(() => {
    if (phase.kind !== "question") return;
    const t = setTimeout(() => submit(phase.q, inputRef.current?.value ?? ""), Math.max(0, phase.deadline - Date.now()));
    return () => clearTimeout(t);
  }, [phase, submit]);

  // Auto-advance from the result.
  useEffect(() => {
    if (phase.kind !== "reveal" || phase.stage !== "result" || !advanceAt) return;
    const t = setTimeout(loadNext, Math.max(0, advanceAt - Date.now()));
    return () => clearTimeout(t);
  }, [phase, advanceAt, loadNext]);

  // Enter continues from the result.
  useEffect(() => {
    if (phase.kind !== "reveal" || phase.stage !== "result") return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Enter") return;
      if (phase.r.done) {
        if (isDaily) router.push(resultsHref());
        else newSet();
      } else loadNext();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [phase, loadNext, router, isDaily, newSet]);

  const current = "q" in phase ? phase.q.index : slots.filter((s) => s !== "pending").length;
  const answeredSoFar = slots.filter((s) => s !== "pending").length;

  return (
    <>
      {flash && <div key={flash.id} className="screen-flash" style={{ background: `radial-gradient(circle at 50% 40%, ${flash.color}, transparent 70%)` }} />}

      <div className="mx-auto max-w-2xl">
        {/* LED scoreboard */}
        <div className="mb-3 flex items-stretch gap-2">
          <div className="flex flex-1 items-center justify-between gap-3 border-4 border-edge bg-[#0b0822] px-3 py-1.5">
            <div>
              <p className="pixel text-[7px] uppercase text-dim"><T>{"Score"}</T></p>
              <p className="scoreboard text-3xl leading-none text-gold">{String(total).padStart(3, "0")}</p>
            </div>
            <div className="text-center">
              <p className="pixel text-[7px] uppercase text-dim"><T>{"Goals"}</T></p>
              <p className="scoreboard text-3xl leading-none text-pitch">{goals}</p>
            </div>
            <div className="text-center">
              <p className="pixel text-[7px] uppercase text-dim"><T>{"Shot"}</T></p>
              <p className="scoreboard text-3xl leading-none text-cyan">{Math.min(current + 1, QUESTIONS_PER_DAY)}/{QUESTIONS_PER_DAY}</p>
            </div>
            <div className="hidden sm:block">
              <RarityStrip size={12} items={slots.map((s, i) =>
                s === "answered" ? "common" : s === "pending" && i === current && phase.kind === "question" ? "pending" : s) as (RarityId | "pending" | "wrong")[]} />
            </div>
          </div>
          <MuteButton />
        </div>

        <ArcadeScene shot={shot} kit={kit} />

        {/* Dialog box under the pitch */}
        <div className="mt-3">
          {phase.kind === "loading" && <div className="card h-40 animate-pulse" />}

          {phase.kind === "error" && (
            <div className="card p-6 text-center">
              <p className="pixel text-sm uppercase text-danger"><T>{"VAR check failed"}</T></p>
              <p className="mt-3 text-muted">{phase.message}</p>
              <button className="btn-primary mt-5" onClick={() => window.location.reload()}><T>{"Try again"}</T></button>
            </div>
          )}

          {phase.kind === "intro-unlimited" && (
            <div className="card p-5 text-center sm:p-6 anim-rise">
              <p className="pixel text-[9px] uppercase text-gold"><T>{"Unlimited · free play · unranked"}</T></p>
              <h1 className="pixel mt-3 text-lg uppercase leading-relaxed sm:text-xl">{phase.info.setIndex > 0 ? <T>{"Continue your set?"}</T> : <T>{"Training ground"}</T>}</h1>
              <p className="mx-auto mt-3 max-w-md text-muted">
                <T>{"Endless sets of seven shots. Same rules: 25 seconds, one answer, rarer answers = better finishes."}</T>
                <span className="text-chalk"> <T>{"Never counts on the leaderboards."}</T></span>
              </p>
              <p className="pixel mt-4 text-[8px] uppercase text-dim"><T>{"Pick a topic"}</T></p>
              <div className="mt-2 flex flex-wrap justify-center gap-1.5">
                {([null, ...Object.keys(CATEGORY_LABELS)] as (Category | null)[]).map((c) => (
                  <button key={c ?? "mixed"} type="button" onClick={() => setCategory(c)}
                    className={`chip ${category === c ? "!bg-pitch !text-edge" : "hover:!text-chalk"}`}>
                    {c ? <T>{CATEGORY_LABELS[c]}</T> : <T>{"Mixed"}</T>}
                  </button>
                ))}
              </div>
              <p className="mt-3 text-sm text-dim">
                {phase.info.stats.sets} <T>{"sets played · best set"}</T> {phase.info.stats.bestSet} · {phase.info.available} <T>{"questions in rotation"}</T>
              </p>
              <button className="btn-primary mt-5" onClick={startGame} disabled={busy}>
                <span className="blink">▶</span> {phase.info.setIndex > 0 ? <T>{"Continue"}</T> : <T>{"Start set"}</T>}
              </button>
            </div>
          )}

          {phase.kind === "intro" && (
            <div className="card p-5 text-center sm:p-6 anim-rise">
              <p className="pixel text-[9px] uppercase text-cyan"><T>{"Matchday #"}</T>{phase.daily.number}</p>
              <h1 className="pixel mt-3 text-lg uppercase leading-relaxed sm:text-xl">
                {phase.daily.status === "in_progress" ? <T>{"Second half!"}</T> : <T>{"Player 1 ready?"}</T>}
              </h1>
              <div className="mx-auto mt-4 grid max-w-md grid-cols-3 gap-2">
                {[["7", "Shots"], ["25s", "Each"], ["1", "Guess"]].map(([n, l]) => (
                  <div key={l} className="border-4 border-edge bg-[#0b0822] py-2">
                    <p className="scoreboard text-3xl leading-none text-gold">{n}</p>
                    <p className="pixel text-[7px] uppercase text-dim"><T>{l}</T></p>
                  </div>
                ))}
              </div>
              <p className="mx-auto mt-4 max-w-md text-muted">
                <T>{"Every right answer is a shot on goal. Common answer: scrappy goal. Rare answer: top bins. The most obscure answers:"}</T> <span className="text-gold"><T>{"a rabona"}</T></span><T>{". Wrong answer: saved."}</T>
              </p>
              {phase.daily.status === "in_progress" && (
                <p className="mt-3 text-gold">{answeredSoFar} <T>{"of 7 taken. A shot you left mid-clock may have expired."}</T></p>
              )}
              <button className="btn-primary mt-5" onClick={startGame} disabled={busy} autoFocus>
                <span className="blink">▶</span> {phase.daily.status === "in_progress" ? <T>{"Continue"}</T> : <T>{"Kick off"}</T>}
              </button>
            </div>
          )}

          {phase.kind === "question" && (
            <form key={phase.q.index} className="card p-4 sm:p-5"
              onSubmit={(e) => { e.preventDefault(); if (answer.trim()) submit(phase.q, answer); }}>
              <ShotClock deadline={phase.deadline} duration={phase.q.durationMs} />
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <span className="chip !text-pitch">Q{phase.q.index + 1} · <T>{CATEGORY_LABELS[phase.q.category]}</T></span>
                <span className="chip" aria-label={`Difficulty ${phase.q.difficulty} of 3`}>
                  {[1, 2, 3].map((n) => <span key={n} className="inline-block size-2 border border-edge" style={{ background: n <= phase.q.difficulty ? "var(--gold)" : "transparent" }} />)}
                </span>
              </div>
              <h1 className="display mt-3 text-2xl font-bold leading-snug sm:text-3xl"><Typewriter text={phase.q.text} /></h1>
              <label htmlFor="answer" className="sr-only"><T>{"Your answer"}</T></label>
              <div className="mt-4 flex gap-2">
                <div className="relative flex-1">
                  <span className="pixel pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-xs text-pitch"><T>{">"}</T></span>
                  <input id="answer" ref={inputRef} className="input-pitch !pl-8" value={answer} maxLength={80}
                    onChange={(e) => setAnswer(e.target.value)} placeholder={tr("your rarest answer")} autoComplete="off"
                    autoCorrect="off" autoCapitalize="words" spellCheck={false} enterKeyHint="send" disabled={busy} />
                </div>
                <button type="submit" className="btn-primary shrink-0" disabled={busy || !answer.trim()}><T>{"Shoot"}</T></button>
              </div>
              <p className="mt-2 text-sm text-dim"><T>{"Accents and nicknames count. Close spelling? We'll ask \"Did you mean…?\" One shot only."}</T></p>
            </form>
          )}

          {phase.kind === "checking" && (
            <div className="card relative overflow-hidden p-5 text-center">
              <div className="var-scan absolute inset-0" />
              <p className="text-muted"><T>{"You said"}</T> <span className="text-chalk">{phase.submitted ? `"${phase.submitted}"` : <T>{"nothing"}</T>}</span></p>
              <p className="pixel mt-4 text-sm uppercase text-pitch timer-danger"><T>{"VAR check..."}</T></p>
              <p className="mt-3 text-sm text-dim"><T>{"Checking the answer and counting how many fans said it"}</T></p>
            </div>
          )}

          {phase.kind === "confirm" && (
            <div className="card p-5 text-center anim-rise" role="alertdialog" aria-labelledby="dym">
              <p className="text-muted"><T>{"You said"}</T> <span className="text-chalk"><T>{"\""}</T>{phase.s.submitted}<T>{"\""}</T></span></p>
              {phase.s.options && phase.s.options.length > 1 ? (
                <>
                  {/* The name fits more than one answer (e.g. both Ronaldos): the player says which one they meant. */}
                  <p id="dym" className="pixel mt-4 text-[10px] uppercase text-cyan"><T>{"Which one do you mean?"}</T></p>
                  <div className="mt-4 flex flex-col items-center gap-2">
                    {phase.s.options.map((o, i) => (
                      <button key={o} className={i === 0 ? "btn-primary w-full max-w-xs" : "btn-ghost w-full max-w-xs"} autoFocus={i === 0} disabled={busy}
                        onClick={() => submit(phase.q, phase.s.submitted, i)}>{o}</button>
                    ))}
                    <button className="text-sm text-dim underline hover:text-chalk" disabled={busy} onClick={() => submit(phase.q, phase.s.submitted, false)}><T>{"Neither"}</T></button>
                  </div>
                  <p className="mt-3 text-sm text-dim"><T>{"The clock is stopped."}</T></p>
                </>
              ) : (
                <>
                  <p id="dym" className="pixel mt-4 text-[10px] uppercase text-cyan"><T>{"Did you mean"}</T></p>
                  <p className="display mt-2 text-2xl font-bold leading-snug sm:text-3xl">{phase.s.suggestion}?</p>
                  <p className="mt-2 text-sm text-dim"><T>{"The clock is stopped. Yes takes this answer; no keeps what you typed."}</T></p>
                  <div className="mt-4 flex flex-wrap justify-center gap-2">
                    <button className="btn-primary" autoFocus disabled={busy} onClick={() => submit(phase.q, phase.s.submitted, true)}><T>{"Yes, that's it"}</T></button>
                    <button className="btn-ghost" disabled={busy} onClick={() => submit(phase.q, phase.s.submitted, false)}><T>{"No"}</T></button>
                  </div>
                </>
              )}
            </div>
          )}

          {phase.kind === "reveal" && (
            <Reveal phase={phase} advanceAt={advanceAt} onNext={loadNext} onNewSet={newSet} busy={busy} total={total} goals={goals} mode={mode} resultsHref={resultsHref()} />
          )}
        </div>
      </div>
    </>
  );
}

const FINISH_TEXT: Record<RarityId, string> = {
  common: "Scrappy goal",
  unusual: "Tucked into the corner",
  rare: "Absolute rocket",
  very_rare: "Top bins!",
  legendary: "What a worldie!",
  one_in_a_million: "A RABONA. One in a million!",
};

function Reveal({ phase, advanceAt, onNext, onNewSet, busy, total, goals, mode, resultsHref }: {
  phase: Extract<Phase, { kind: "reveal" }>; advanceAt: number | null; onNext: () => void; onNewSet: () => void;
  busy: boolean; total: number; goals: number; mode: GameMode; resultsHref: string;
}) {
  const { r, stage } = phase;
  const tier = r.rarity ? TIER_BY_ID[r.rarity] : null;
  const timedOut = r.timedOut && !r.submitted;
  const showResult = stage === "result";
  return (
    <div className={`card relative p-4 text-center sm:p-5 ${showResult && !tier ? "anim-shake" : ""}`}>
      <p className="text-muted">
        <T>{"You said"}</T> <span className="text-chalk">{r.submitted ? `"${r.submitted}"` : <T>{"nothing"}</T>}</span>
        {r.matched && r.matched.toLowerCase() !== r.submitted.toLowerCase() && <> → <span className="text-chalk">{r.matched}</span></>}
      </p>

      {tier && r.rarity && (
        <div className="relative mt-3">
          {stage === "flight" ? (
            <>
              <p className="pixel mb-3 text-[9px] uppercase text-pitch"><T>{"✓ Valid! Shot incoming..."}</T></p>
              <RarityReel result={r.rarity} duration={phase.flightMs} />
            </>
          ) : (
            <>
              <Confetti count={CONFETTI[r.rarity]} colors={[tier.color, "#fff6e3", "#7cf03d"]} />
              <div className="mx-auto inline-block border-4 border-edge px-5 py-3 anim-pop sheen" style={{ background: tier.color }}>
                <p className="pixel whitespace-nowrap text-sm uppercase text-edge sm:text-base"><T>{tier.label}</T></p>
              </div>
              <p className="scoreboard mt-2 text-6xl leading-none" style={{ color: tier.color }}>+<CountUp to={r.points} /></p>
              <p className="pixel mt-2 text-[9px] uppercase text-chalk"><T>{FINISH_TEXT[r.rarity]}</T></p>
              <p className="mt-2 text-sm text-muted">
                {r.sameRealCount === 0 ? <T>{"No other fan has given this answer yet."}</T> : `${r.sameRealCount} other fan${r.sameRealCount === 1 ? "" : "s"} gave this answer too.`}
              </p>
            </>
          )}
        </div>
      )}

      {!tier && (
        stage === "flight" ? (
          <p className="pixel mt-4 text-[10px] uppercase text-gold"><T>{"Shot incoming..."}</T></p>
        ) : (
          <>
            <p className="pixel mt-4 text-base uppercase text-danger anim-pop">{timedOut ? <T>{"Time up!"}</T> : <T>{"Saved!"}</T>}</p>
            <p className="mt-2 text-muted">{timedOut ? <T>{"The whistle went before you shot."}</T> : <T>{"That isn't one of the accepted answers."}</T>} <T>{"0 points."}</T></p>
          </>
        )
      )}

      {showResult && (
        <div className="mt-4">
          {r.done && mode === "unlimited" ? (
            <div className="anim-rise">
              <p className="pixel text-xs uppercase leading-relaxed"><T>{"Set over ·"}</T> {goals}<T>{"/7 goals ·"}</T> <span className="text-gold">{total} <T>{"pts"}</T></span></p>
              <p className="mt-1 text-sm text-dim"><T>{"Unranked: practice points never touch the leaderboards."}</T></p>
              <div className="mt-4 flex flex-wrap justify-center gap-2">
                <button className="btn-primary" onClick={onNewSet} disabled={busy}><T>{"▶ Next set"}</T></button>
                <Link href="/" className="btn-ghost"><T>{"Quit"}</T></Link>
              </div>
            </div>
          ) : r.done ? (
            <div className="anim-rise">
              <p className="pixel text-xs uppercase leading-relaxed"><T>{"Full-time! ·"}</T> {goals}<T>{"/7 goals ·"}</T> <span className="text-gold">{total} <T>{"pts"}</T></span></p>
              <Link href={resultsHref} className="btn-primary mt-4"><T>{"▶ Match report"}</T></Link>
            </div>
          ) : (
            <button className="btn-primary relative overflow-hidden" onClick={onNext} disabled={busy}>
              <T>{"Next shot ▶"}</T>
              {advanceAt && <AdvanceBar until={advanceAt} />}
            </button>
          )}
        </div>
      )}
    </div>
  );
}

function AdvanceBar({ until }: { until: number }) {
  // drawn straight on the element: a state update every frame re-rendered the whole game 60 times a second
  const bar = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    let raf = 0;
    const tick = () => {
      const w = Math.max(0, ((until - Date.now()) / AUTO_ADVANCE_MS) * 100);
      if (bar.current) bar.current.style.width = `${w}%`;
      if (w > 0) raf = requestAnimationFrame(tick);
    };
    tick();
    return () => cancelAnimationFrame(raf);
  }, [until]);
  return <span ref={bar} className="absolute bottom-0 left-0 h-1.5 bg-black/40" style={{ width: "100%" }} />;
}
