"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { Confetti } from "@/components/game/Confetti";
import { PitchWorld, type WorldEvent } from "@/components/game/PitchWorld";
import { RarityReel } from "@/components/game/RarityReel";
import { RarityStrip } from "@/components/Rarity";
import { api, ApiError } from "@/lib/api";
import { isMuted, setMuted, sfx, unlockAudio } from "@/lib/sfx";
import {
  CATEGORY_LABELS, QUESTIONS_PER_DAY, TIER_BY_ID, metresFor, zoneFor,
  type AnswerReveal, type Category, type DailyInfo, type RarityId, type ServedQuestion, type UnlimitedInfo,
} from "@/lib/shared";

export type GameMode = "daily" | "unlimited";

type Slot = RarityId | "wrong" | "pending" | "answered";
type Phase =
  | { kind: "loading" }
  | { kind: "error"; message: string }
  | { kind: "intro"; daily: DailyInfo }
  | { kind: "intro-unlimited"; info: UnlimitedInfo }
  | { kind: "question"; q: ServedQuestion; deadline: number }
  | { kind: "checking"; q: ServedQuestion; submitted: string }
  | { kind: "reveal"; q: ServedQuestion; r: AnswerReveal; stage: "flight" | "result"; flightMs: number };

const AUTO_ADVANCE_MS = 6500;
const VAR_MS = 800;
const INTENSITY: Record<RarityId, number> = { common: 0.1, unusual: 0.2, rare: 0.4, very_rare: 0.6, legendary: 0.85, one_in_a_million: 1 };
const CONFETTI: Record<RarityId, number> = { common: 0, unusual: 10, rare: 22, very_rare: 36, legendary: 60, one_in_a_million: 96 };
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

function TimerRing({ deadline, duration }: { deadline: number; duration: number }) {
  const [left, setLeft] = useState(duration);
  const lastTick = useRef<number | null>(null);
  useEffect(() => {
    let raf = 0;
    const tick = () => {
      const l = Math.max(0, deadline - Date.now());
      setLeft(l);
      const s = Math.ceil(l / 1000);
      if (s <= 5 && s > 0 && lastTick.current !== s) {
        lastTick.current = s;
        sfx.tick(s === 1 ? 1300 : 950, 0.04);
      }
      raf = requestAnimationFrame(tick);
    };
    tick();
    return () => cancelAnimationFrame(raf);
  }, [deadline]);
  const frac = left / duration;
  const secs = Math.ceil(left / 1000);
  const r = 34;
  const c = 2 * Math.PI * r;
  const color = secs <= 5 ? "var(--danger)" : secs <= 10 ? "var(--gold)" : "var(--pitch)";
  return (
    <div className={`relative size-20 shrink-0 ${secs <= 5 && left > 0 ? "timer-danger" : ""}`} role="timer" aria-label={`${secs} seconds left`}>
      <svg viewBox="0 0 80 80" className="size-20 -rotate-90">
        <circle cx="40" cy="40" r={r} fill="none" stroke="rgba(255,255,255,.08)" strokeWidth="6" />
        <circle cx="40" cy="40" r={r} fill="none" stroke={color} strokeWidth="6" strokeLinecap="round"
          strokeDasharray={c} strokeDashoffset={c * (1 - frac)} style={{ transition: "stroke .3s" }} />
      </svg>
      <span className="scoreboard absolute inset-0 grid place-items-center text-2xl font-bold" style={{ color }}>{secs}</span>
    </div>
  );
}

function CountUp({ to, from = 0, ms = 700 }: { to: number; from?: number; ms?: number }) {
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

function MuteButton() {
  const [m, setM] = useState(false);
  useEffect(() => setM(isMuted()), []);
  return (
    <button type="button" onClick={() => { unlockAudio(); setMuted(!m); setM(!m); }}
      className="grid size-8 place-items-center rounded-full border border-line-strong text-muted hover:text-chalk"
      aria-label={m ? "Unmute sound" : "Mute sound"} title={m ? "Sound off" : "Sound on"}>
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M11 5 6 9H2v6h4l5 4z" />
        {m ? <path d="m22 9-6 6m0-6 6 6" /> : <path d="M15.5 8.5a5 5 0 0 1 0 7M19 5a10 10 0 0 1 0 14" />}
      </svg>
    </button>
  );
}

export function GameRunner({ mode, unlimited }: { mode: GameMode; unlimited?: UnlimitedInfo }) {
  const router = useRouter();
  const [phase, setPhase] = useState<Phase>({ kind: "loading" });
  const [slots, setSlots] = useState<Slot[]>(Array(QUESTIONS_PER_DAY).fill("pending"));
  const [answer, setAnswer] = useState("");
  const [busy, setBusy] = useState(false);
  const [total, setTotal] = useState(0);
  const [world, setWorld] = useState<WorldEvent>({ id: 0, kind: "place", from: 0, to: 0, duration: 0, rarity: null, points: 0 });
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
      setWorld({ id: eventId.current++, kind: "place", from: unlimited.setPoints, to: unlimited.setPoints, duration: 0, rarity: null, points: 0 });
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
        setWorld({ id: eventId.current++, kind: "place", from: daily.scoreSoFar, to: daily.scoreSoFar, duration: 0, rarity: null, points: 0 });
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
    setWorld({ id: eventId.current++, kind: "place", from: 0, to: 0, duration: 0, rarity: null, points: 0 });
    sfx.whistle(1);
    loadNext();
  }, [loadNext]);

  const startGame = () => {
    unlockAudio();
    sfx.whistle(1);
    loadNext();
  };

  const submit = useCallback(async (q: ServedQuestion, text: string) => {
    if (submittedRef.current) return;
    submittedRef.current = true;
    setBusy(true);
    setPhase({ kind: "checking", q, submitted: text });
    try {
      const [r] = await Promise.all([
        isDaily
          ? api<AnswerReveal>("/api/game/answer", { method: "POST", json: { index: q.index, answer: text } })
          : api<AnswerReveal>("/api/unlimited/answer", { method: "POST", json: { answer: text } }),
        sleep(VAR_MS),
      ]);
      const markSlot = () => setSlots((s) => s.map((x, i) => (i === q.index ? r.rarity ?? "wrong" : x)));
      const from = totalRef.current;
      if (r.correct && r.rarity) {
        const rarity = r.rarity;
        const flightMs = 900 + r.points * 14;
        setWorld({ id: eventId.current++, kind: "kick", from, to: from + r.points, duration: flightMs, rarity, points: r.points });
        sfx.kick(r.points / 100);
        setPhase({ kind: "reveal", q, r, stage: "flight", flightMs });
        await sleep(flightMs);
        totalRef.current = from + r.points;
        setTotal(totalRef.current);
        markSlot();
        sfx.roar(INTENSITY[rarity]);
        if (rarity === "legendary" || rarity === "one_in_a_million") setFlash({ id: Date.now(), color: TIER_BY_ID[rarity].color });
        setPhase({ kind: "reveal", q, r, stage: "result", flightMs });
      } else {
        const timedOut = r.timedOut && !r.submitted;
        markSlot();
        setWorld({ id: eventId.current++, kind: timedOut ? "whistle" : "intercept", from, to: from, duration: 0, rarity: null, points: 0 });
        if (timedOut) sfx.whistle(2);
        else sfx.groan();
        setPhase({ kind: "reveal", q, r, stage: "result", flightMs: 0 });
      }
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

  return (
    <>
      <PitchWorld event={world} />
      {flash && <div key={flash.id} className="screen-flash" style={{ background: `radial-gradient(circle at 50% 70%, ${flash.color}, transparent 70%)` }} />}

      <div className="relative z-10 mx-auto max-w-2xl">
        {/* HUD */}
        <div className="mb-4 flex items-center justify-between gap-3 rounded-2xl border border-line bg-bg/70 px-3 py-2 backdrop-blur-md">
          <RarityStrip size={16} items={slots.map((s, i) =>
            s === "answered" ? "common" : s === "pending" && i === current && phase.kind === "question" ? "pending" : s) as (RarityId | "pending" | "wrong")[]} />
          <div className="flex items-center gap-3">
            <div className="text-right leading-tight">
              <p className="scoreboard text-sm"><span className="text-chalk font-bold">{total}</span><span className="text-dim"> pts · </span><span className="text-pitch">{metresFor(total)}m</span></p>
              <p className="text-[.65rem] font-bold uppercase tracking-[.16em] text-muted">{zoneFor(total)}</p>
            </div>
            <MuteButton />
          </div>
        </div>

        {phase.kind === "loading" && <div className="card card-solid h-64 animate-pulse" />}

        {phase.kind === "error" && (
          <div className="card card-solid p-8 text-center">
            <p className="display text-3xl font-black uppercase">VAR check failed</p>
            <p className="mt-2 text-muted">{phase.message}</p>
            <button className="btn-primary mt-6" onClick={() => window.location.reload()}>Try again</button>
          </div>
        )}

        {phase.kind === "intro-unlimited" && (
          <div className="card card-solid p-7 text-center anim-rise">
            <p className="text-xs font-bold uppercase tracking-[.2em] text-gold">RABONA Unlimited · unranked</p>
            <h1 className="display mt-2 text-5xl font-black uppercase leading-none">
              {phase.info.setIndex > 0 ? "Back to your set" : "Training ground"}
            </h1>
            <p className="mx-auto mt-4 max-w-md text-muted">
              Endless sets of seven, same rules: 25 seconds, one answer, rarer answers travel further.
              Points here are for practice and bragging only. <span className="text-chalk">They never count toward the leaderboards.</span>
            </p>
            <p className="mt-5 text-xs font-bold uppercase tracking-[.2em] text-muted">Pick a topic</p>
            <div className="mt-2 flex flex-wrap justify-center gap-1.5">
              {([null, ...Object.keys(CATEGORY_LABELS)] as (Category | null)[]).map((c) => (
                <button key={c ?? "mixed"} type="button" onClick={() => setCategory(c)}
                  className={`rounded-full border px-3 py-1 text-sm font-semibold transition-colors ${category === c ? "border-pitch bg-pitch/15 text-pitch" : "border-line-strong text-muted hover:text-chalk"}`}>
                  {c ? CATEGORY_LABELS[c] : "Mixed"}
                </button>
              ))}
            </div>
            <p className="mt-4 text-xs text-dim">
              {phase.info.stats.sets} sets played · best set {phase.info.stats.bestSet} · {phase.info.available} questions in rotation (upcoming daily questions are held back)
            </p>
            <button className="btn-primary mt-6 text-lg" onClick={startGame} disabled={busy}>
              {phase.info.setIndex > 0 ? "Resume set" : "Start a set"} →
            </button>
          </div>
        )}

        {phase.kind === "intro" && (
          <div className="card card-solid p-7 text-center anim-rise">
            <p className="text-xs font-bold uppercase tracking-[.2em] text-muted">Matchday #{phase.daily.number}</p>
            <h1 className="display mt-2 text-5xl font-black uppercase leading-none">
              {phase.daily.status === "in_progress" ? "Second half" : "Ready for kick-off?"}
            </h1>
            <p className="mx-auto mt-4 max-w-md text-muted">
              Your ball starts on your own goal line. Every correct answer kicks it upfield, and <span className="text-chalk">rarer answers travel further</span>.
              Wrong answers get intercepted. A perfect 700 lands it in the top corner.
            </p>
            <ul className="mx-auto mt-5 max-w-sm space-y-1.5 text-left text-sm text-muted">
              <li>⚽ <span className="text-chalk">7 questions</span>, the same for every player today</li>
              <li>⏱ <span className="text-chalk">25 seconds</span> each; the clock starts when a question appears</li>
              <li>🎯 <span className="text-chalk">One answer</span> per question</li>
            </ul>
            {phase.daily.status === "in_progress" && (
              <p className="mt-4 text-sm text-gold">You've answered {phase.daily.answeredCount} of 7. A question you left mid-clock may have expired.</p>
            )}
            <button className="btn-primary mt-6 text-lg" onClick={startGame} disabled={busy} autoFocus>
              {phase.daily.status === "in_progress" ? "Resume" : "Kick off"} →
            </button>
          </div>
        )}

        {phase.kind === "question" && (
          <form key={phase.q.index} className="card card-solid p-6 sm:p-7 anim-rise"
            onSubmit={(e) => { e.preventDefault(); if (answer.trim()) submit(phase.q, answer); }}>
            <div className="flex items-start justify-between gap-4">
              <div>
                <div className="flex flex-wrap gap-2">
                  <span className="chip !text-pitch !border-pitch/30">Q{phase.q.index + 1} · {CATEGORY_LABELS[phase.q.category]}</span>
                  <span className="chip">{"●".repeat(phase.q.difficulty)}{"○".repeat(3 - phase.q.difficulty)}</span>
                </div>
                <h1 className="display mt-4 text-3xl font-extrabold leading-[1.05] sm:text-4xl">{phase.q.text}</h1>
              </div>
              <TimerRing deadline={phase.deadline} duration={phase.q.durationMs} />
            </div>
            <label htmlFor="answer" className="sr-only">Your answer</label>
            <input id="answer" ref={inputRef} className="input-pitch mt-6" value={answer} maxLength={80}
              onChange={(e) => setAnswer(e.target.value)} placeholder="Type your rarest answer…" autoComplete="off"
              autoCorrect="off" autoCapitalize="words" spellCheck={false} enterKeyHint="send" disabled={busy} />
            <div className="mt-4 flex items-center justify-between gap-3">
              <p className="text-xs text-dim">Spelling, accents and nicknames are forgiven. One shot only.</p>
              <button type="submit" className="btn-primary shrink-0 whitespace-nowrap" disabled={busy || !answer.trim()}>Shoot ⚽</button>
            </div>
          </form>
        )}

        {phase.kind === "checking" && (
          <div className="card card-solid relative overflow-hidden p-6 text-center sm:p-8">
            <div className="var-scan absolute inset-0" />
            <p className="text-sm text-muted">Q{phase.q.index + 1} · {phase.q.text}</p>
            <p className="mt-4 text-lg">You said <span className="font-bold">{phase.submitted ? `“${phase.submitted}”` : "nothing"}</span></p>
            <p className="display mt-6 text-4xl font-black uppercase tracking-wider text-pitch timer-danger">VAR check…</p>
            <p className="mt-2 text-xs text-dim">Checking the answer and counting how many fans said it</p>
          </div>
        )}

        {phase.kind === "reveal" && <Reveal phase={phase} advanceAt={advanceAt} onNext={loadNext} onNewSet={newSet} busy={busy} total={total} mode={mode} resultsHref={resultsHref()} />}
      </div>
    </>
  );
}

function Reveal({ phase, advanceAt, onNext, onNewSet, busy, total, mode, resultsHref }: {
  phase: Extract<Phase, { kind: "reveal" }>; advanceAt: number | null; onNext: () => void; onNewSet: () => void;
  busy: boolean; total: number; mode: GameMode; resultsHref: string;
}) {
  const { r, q, stage } = phase;
  const tier = r.rarity ? TIER_BY_ID[r.rarity] : null;
  const color = tier?.color ?? "var(--danger)";
  const big = r.rarity === "legendary" || r.rarity === "one_in_a_million";
  const timedOut = r.timedOut && !r.submitted;
  const showResult = stage === "result";
  return (
    <div className={`card card-solid relative px-5 py-5 text-center sm:p-7 ${tier ? "" : "anim-shake"}`}
      style={showResult ? { borderColor: `color-mix(in srgb, ${color} 45%, transparent)`, boxShadow: `0 0 90px -30px ${color}` } : undefined}>
      <p className="text-sm text-muted">Q{q.index + 1} · {q.text}</p>
      <p className="mt-2 text-base sm:mt-3 sm:text-lg">
        You said <span className="font-bold">{r.submitted ? `“${r.submitted}”` : "nothing"}</span>
        {r.matched && r.matched.toLowerCase() !== r.submitted.toLowerCase() && <span className="text-muted"> → <span className="text-chalk">{r.matched}</span></span>}
      </p>

      {tier && r.rarity && (
        <div className="relative mt-5">
          {stage === "flight" ? (
            <>
              <p className="mb-2 text-xs font-bold uppercase tracking-[.2em] text-pitch">✓ Valid! How rare was it?</p>
              <RarityReel result={r.rarity} duration={phase.flightMs} />
            </>
          ) : (
            <>
              <Confetti count={CONFETTI[r.rarity]} colors={[tier.color, "#f2f7f4", "#2fe076"]} />
              <div className="mx-auto inline-block rounded-2xl px-6 py-3 anim-pop glow-ring sheen"
                style={{ background: `${tier.color}18`, border: `1.5px solid ${tier.color}`, ["--glow" as string]: `${tier.color}66` }}>
                <p className={`display whitespace-nowrap font-black uppercase leading-none ${big ? "text-4xl sm:text-6xl" : "text-3xl sm:text-4xl"}`} style={{ color: tier.color }}>{tier.label}</p>
              </div>
              <p className="scoreboard mt-3 text-4xl font-bold sm:mt-4 sm:text-5xl" style={{ color: tier.color }}>+<CountUp to={r.points} /></p>
              <p className="mt-2 text-xs text-muted sm:text-sm">
                {r.sameRealCount === 0 ? "No other real fan has given this answer today." : `${r.sameRealCount} other real fan${r.sameRealCount === 1 ? "" : "s"} gave this answer.`}{" "}
                {(r.share * 100).toFixed(1)}% of the answer pool{r.simulatedIncluded ? " (incl. simulated baseline)" : ""}.
              </p>
              <p className="mt-1 hidden text-xs text-dim sm:block">Ball now {metresFor(total)}m upfield · {zoneFor(total)}. Rarity is live until the 00:00 UTC reset.</p>
            </>
          )}
        </div>
      )}

      {!tier && (
        <>
          <p className="display mt-5 text-5xl font-black uppercase anim-pop" style={{ color: "var(--danger)" }}>{timedOut ? "Time's up" : "Intercepted"}</p>
          <p className="mt-2 text-muted">{timedOut ? "The whistle went before you shot." : "That isn't one of the accepted answers."} The ball stays where it is. 0 points.</p>
          <p className="mt-1 hidden text-xs text-dim sm:block">Popular valid answers are revealed in your match report.</p>
        </>
      )}

      {showResult && (
        <div className="mt-4 sm:mt-6">
          {r.done && mode === "unlimited" ? (
            <div className="anim-rise">
              <p className="display text-2xl font-black uppercase">Set complete · {total} pts · {zoneFor(total)}</p>
              <p className="mt-1 text-xs text-dim">Unranked: practice points don't touch the leaderboards.</p>
              <div className="mt-4 flex flex-wrap justify-center gap-2">
                <button className="btn-primary text-lg" onClick={onNewSet} disabled={busy}>Play another set →</button>
                <Link href="/" className="btn-ghost">Done for now</Link>
              </div>
            </div>
          ) : r.done ? (
            <div className="anim-rise">
              <p className="display text-2xl font-black uppercase">Full-time · {total} pts · {zoneFor(total)}</p>
              <Link href={resultsHref} className="btn-primary mt-4 text-lg">See match report →</Link>
            </div>
          ) : (
            <button className="btn-primary relative overflow-hidden" onClick={onNext} disabled={busy}>
              Next question →
              {advanceAt && <AdvanceBar until={advanceAt} />}
            </button>
          )}
        </div>
      )}
      <p className="mt-4 hidden text-[.7rem] text-dim sm:block"><Link href="/how-to-play" className="hover:text-muted">How rarity is calculated</Link></p>
    </div>
  );
}

function AdvanceBar({ until }: { until: number }) {
  const [w, setW] = useState(100);
  useEffect(() => {
    let raf = 0;
    const tick = () => {
      setW(Math.max(0, ((until - Date.now()) / AUTO_ADVANCE_MS) * 100));
      raf = requestAnimationFrame(tick);
    };
    tick();
    return () => cancelAnimationFrame(raf);
  }, [until]);
  return <span className="absolute bottom-0 left-0 h-1 bg-black/30" style={{ width: `${w}%` }} />;
}
