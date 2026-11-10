"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { createGolazo, type Callout, type Snapshot } from "@/lib/golazo/engine";
import { drawIcon, drawStrip, type Outcome } from "@/lib/golazo/scene";
import {
  GOAL, MISS, PER_RUN, RUNS, RUNS_A_DAY, SECONDS, SPARE, dayNumber, loadDay, nextDayAt, resetDay, saveDay, todaysRuns,
  type DayRecord,
} from "@/lib/golazo/rules";
import { MuteButton, ShotClock, Typewriter, CountUp } from "@/components/game/GameRunner";
import { LiveCountdown } from "@/components/Countdown";
import { PixelIcon } from "@/components/PixelIcon";
import { T } from "@/components/T";
import { useT } from "@/components/I18n";
import { unlockAudio } from "@/lib/sfx";

type View = "intro" | "play" | "runover" | "day";
const fmt = (n: number) => n.toLocaleString("en");

/**
 * DAILY GOLAZO, laid out like DAILY RABONA's game screen: the LED scoreboard, the pitch, and the dialog card under
 * it (the question with the shot clock, then what happened, then the run's card). Three runs a day; the day's runs
 * and progress are kept on this device for now (src/lib/golazo/rules.ts). ?reset starts the day again (testing).
 */
export function GolazoGame() {
  const tr = useT();
  const canvas = useRef<HTMLCanvasElement>(null);
  const engine = useRef<ReturnType<typeof createGolazo> | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const [dayNo, setDayNo] = useState(0);
  const [day, setDay] = useState<DayRecord>({ runs: [] });
  const [view, setView] = useState<View>("intro");
  const [snap, setSnap] = useState<Snapshot | null>(null);
  const [callout, setCallout] = useState<(Callout & { id: number }) | null>(null);
  const [shake, setShake] = useState(false);
  const [answer, setAnswer] = useState("");
  const runNo = Math.min(day.runs.length, RUNS_A_DAY - 1);
  const dayRef = useRef({ dayNo, day });
  dayRef.current = { dayNo, day };

  // Today (by the UTC date) and what's already been played on this device.
  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    const n = dayNumber(Date.now(), Number(q.get("day")) || 0);
    if (q.has("reset")) resetDay(n);
    const d = loadDay(n);
    setDayNo(n); setDay(d);
    if (d.runs.length >= RUNS_A_DAY) setView("day");
  }, []);

  const runOver = useCallback((s: Snapshot) => {
    const { dayNo: n, day: d } = dayRef.current;
    const i = d.runs.length;
    const next: DayRecord = { runs: [...d.runs, { run: todaysRuns(n)[i], score: s.score, res: s.results.slice(0, PER_RUN), goal: s.goal, time: s.time }] };
    saveDay(n, next); setDay(next); setView("runover");
  }, []);

  useEffect(() => {
    const e = createGolazo(canvas.current!, {
      change: setSnap,
      callout: (c) => {
        setCallout({ ...c, id: Date.now() });
        if (c.tone === "bad") { setShake(true); setTimeout(() => setShake(false), 420); }
      },
      runOver,
    });
    engine.current = e;
    return () => { e.destroy(); engine.current = null; };
  }, [runOver]);

  // A new question: empty box, focused.
  useEffect(() => {
    if (snap?.phase === "ask") { setAnswer(""); input.current?.focus({ preventScroll: true }); }
  }, [snap?.phase, snap?.stage]);

  const kickOff = () => {
    unlockAudio();
    const run = RUNS[todaysRuns(dayNo)[runNo]];
    setView("play"); setCallout(null);
    engine.current?.start(run);
  };
  const afterRun = () => {
    engine.current?.idle();
    setView(day.runs.length >= RUNS_A_DAY ? "day" : "intro");
  };

  const run = dayNo ? RUNS[todaysRuns(dayNo)[runNo]] : RUNS[0];
  const s = snap;
  const beaten = s?.results.filter((r) => r !== "out").length ?? 0;
  const hearts = view === "play" && s ? s.hearts : SPARE;

  return (
    <div className="mx-auto max-w-2xl">
      {/* LED scoreboard */}
      <div className="mb-3 flex items-stretch gap-2">
        <div className="flex flex-1 items-center justify-between gap-3 border-4 border-edge bg-[#0b0822] px-3 py-1.5">
          <div>
            <p className="pixel text-[7px] uppercase text-dim"><T>{"Score"}</T></p>
            <p className="scoreboard text-3xl leading-none text-gold">{String(view === "play" && s ? s.score : 0).padStart(3, "0")}</p>
          </div>
          <div className="text-center">
            <p className="pixel text-[7px] uppercase text-dim"><T>{"Beaten"}</T></p>
            <p className="scoreboard text-3xl leading-none text-pitch">{view === "play" ? beaten : 0}/{PER_RUN}</p>
          </div>
          <div className="text-center">
            <p className="pixel text-[7px] uppercase text-dim"><T>{"Run"}</T></p>
            <p className="scoreboard text-3xl leading-none text-cyan">{Math.min(runNo + 1, RUNS_A_DAY)}/{RUNS_A_DAY}</p>
          </div>
          <div className="text-center" aria-label={`${hearts} ${tr("spare heart")}`}>
            <p className="pixel text-[7px] uppercase text-dim"><T>{"Heart"}</T></p>
            <p className="mt-1 flex justify-center gap-1">
              {Array.from({ length: SPARE }, (_, i) => (
                <PixelIcon key={i} name="heart" size={20} className={i < hearts ? "text-danger" : "text-dim opacity-40"} />
              ))}
            </p>
          </div>
        </div>
        <MuteButton />
      </div>

      {/* The pitch */}
      <div className={`relative overflow-hidden border-4 border-edge bg-[#120e2e] ${shake ? "anim-shake" : ""}`} style={{ aspectRatio: "4 / 3" }}>
        <canvas ref={canvas} className="block size-full [image-rendering:pixelated]" role="img" aria-label={tr("The pitch from behind your player: five defenders and the keeper between you and the goal")} />
        {callout && (
          <div key={callout.id} className="pointer-events-none absolute inset-x-0 top-[30%] flex justify-center">
            <span className={`callout ${callout.tone === "goal" ? "text-[clamp(22px,7vw,40px)]" : "text-[clamp(16px,4.6vw,28px)]"}`}
              style={{ color: callout.tone === "good" ? "var(--pitch)" : callout.tone === "bad" ? "var(--danger)" : "var(--gold)" }}>
              <T>{callout.text}</T>
            </span>
          </div>
        )}
      </div>

      {/* Dialog box under the pitch */}
      <div className="mt-3">
        {!dayNo && <div className="card h-40 animate-pulse" />}

        {dayNo > 0 && view === "intro" && (
          <div className="card p-5 text-center sm:p-6 anim-rise">
            <p className="pixel text-[9px] uppercase text-cyan"><T>{"Daily GOLAZO #"}</T>{dayNo}</p>
            <h1 className="pixel mt-3 text-lg uppercase leading-relaxed sm:text-xl">
              <T>{"Run"}</T> {runNo + 1} <T>{"of"}</T> {RUNS_A_DAY}
            </h1>
            <div className="mx-auto mt-4 grid max-w-md grid-cols-3 gap-2">
              {[[String(PER_RUN), "Defenders"], [`${SECONDS}s`, "Each"], [String(SPARE), "Spare heart"]].map(([n, l]) => (
                <div key={l} className="border-4 border-edge bg-[#0b0822] py-2">
                  <p className="scoreboard text-3xl leading-none text-gold">{n}</p>
                  <p className="pixel text-[7px] uppercase text-dim"><T>{l}</T></p>
                </div>
              ))}
            </div>
            <p className="mx-auto mt-4 max-w-md text-muted">
              <T>{"Every right answer dribbles you past a defender: 100 points, plus up to 100 for speed. A wrong answer costs 50 and your spare heart, but you keep the ball; a second one and you're tackled. Beat all five and shoot:"}</T>{" "}
              <span className="text-gold">+{GOAL}</span>.
            </p>
            <button className="btn-primary mt-5" onClick={kickOff} autoFocus>
              <span className="blink">▶</span> <T>{"Kick off"}</T>
            </button>
          </div>
        )}

        {view === "play" && s?.phase === "ask" && (
          <form key={s.stage} className="card p-4 sm:p-5"
            onSubmit={(e) => { e.preventDefault(); if (answer.trim()) engine.current?.answer(answer); }}>
            <ShotClock deadline={s.deadline} duration={SECONDS * 1000} />
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <span className="chip !text-pitch"><T>{"Defender"}</T> {s.stage + 1}/{PER_RUN} · <T>{run[s.stage].topic}</T></span>
              <span className="chip"><T>{"Run"}</T> {runNo + 1}/{RUNS_A_DAY}</span>
            </div>
            {/* dir="auto": the sample questions are English, so they read left to right inside the Arabic page too. */}
            <h1 dir="auto" className="display mt-3 text-2xl font-bold leading-snug sm:text-3xl"><Typewriter text={run[s.stage].q} /></h1>
            <label htmlFor="golazo-answer" className="sr-only"><T>{"Your answer"}</T></label>
            <div className="mt-4 flex gap-2">
              <div className="relative flex-1">
                <span className="pixel pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-xs text-pitch"><T>{">"}</T></span>
                <input id="golazo-answer" ref={input} className="input-pitch !pl-8" value={answer} maxLength={80}
                  onChange={(e) => setAnswer(e.target.value)} placeholder={tr("your answer")} autoComplete="off"
                  autoCorrect="off" autoCapitalize="words" spellCheck={false} enterKeyHint="go" />
              </div>
              <button type="submit" className="btn-primary shrink-0" disabled={!answer.trim()}><T>{"Dribble"}</T></button>
            </div>
            <p className="mt-2 text-sm text-dim"><T>{"Accents, nicknames and small typos count. One answer per defender."}</T></p>
          </form>
        )}

        {view === "play" && s && s.phase !== "ask" && s.phase !== "idle" && s.last && (
          <div className="card p-5 text-center anim-rise" aria-live="polite">
            {s.phase === "shoot" || s.phase === "scored" || (s.phase === "over" && s.goal) ? (
              <>
                <p className="pixel text-sm uppercase text-gold"><T>{s.goal ? "GOLAZO!" : "Five beaten. Shoot!"}</T></p>
                {s.goal && <p className="scoreboard mt-2 text-5xl leading-none text-gold">+<CountUp to={GOAL} /></p>}
              </>
            ) : s.last.ok ? (
              <>
                <p className="pixel text-sm uppercase text-pitch"><T>{"Past him!"}</T></p>
                <p className="mt-2 text-chalk">{s.last.answer} <span className="text-dim">· {s.last.secs.toFixed(1)}s</span></p>
                <p className="scoreboard mt-2 text-5xl leading-none text-pitch">+<CountUp to={s.last.points} /></p>
              </>
            ) : (
              <>
                <p className={`pixel text-sm uppercase ${s.results.includes("out") ? "text-danger" : "text-gold"}`}>
                  <T>{s.results.includes("out") ? "Tackled!" : "Heart lost, ball kept"}</T>
                </p>
                <p className="mt-2 text-muted">
                  <T>{s.last.timedOut ? "Time's up." : "Not quite."}</T> <T>{"It was"}</T> <span className="text-chalk">{s.last.answer}</span>.
                </p>
                <p className="scoreboard mt-2 text-5xl leading-none text-danger">−{MISS}</p>
              </>
            )}
          </div>
        )}

        {view === "runover" && day.runs.length > 0 && (
          <RunCard record={day.runs[day.runs.length - 1]} snap={s} questions={RUNS[day.runs[day.runs.length - 1].run]}
            runIndex={day.runs.length - 1} onNext={afterRun} />
        )}

        {view === "day" && dayNo > 0 && <DayCard dayNo={dayNo} day={day} />}
      </div>
    </div>
  );
}

function StripCanvas({ res, goal }: { res: Outcome[]; goal: boolean }) {
  const c = useRef<HTMLCanvasElement>(null);
  useEffect(() => { drawStrip(c.current!, res, goal); }, [res, goal]);
  return <canvas ref={c} className="block w-full border-4 border-edge [image-rendering:pixelated]" aria-hidden />;
}
function IconCanvas({ r }: { r: Outcome | "goal" }) {
  const c = useRef<HTMLCanvasElement>(null);
  useEffect(() => { drawIcon(c.current!, r); }, [r]);
  return <canvas ref={c} className="block w-[30px] [image-rendering:pixelated]" aria-hidden />;
}

/** The end of a run: the score, the run drawn as a strip of pitch, and each question with what you answered. */
function RunCard({ record, snap, questions, runIndex, onNext }: {
  record: DayRecord["runs"][number]; snap: Snapshot | null; questions: (typeof RUNS)[number]; runIndex: number; onNext: () => void;
}) {
  const tackledAt = record.res.indexOf("out");
  return (
    <div className="card p-5 sm:p-6 anim-rise">
      <h2 className={`pixel text-center text-base uppercase leading-relaxed ${record.goal ? "text-gold" : "text-danger"}`} style={{ textShadow: "3px 3px 0 #07051a" }}>
        {record.goal ? <><T>{"GOLAZO!"}</T> <T>{"Run"}</T> {runIndex + 1} <T>{"done"}</T></> : <><T>{"Tackled at defender"}</T> {tackledAt + 1}</>}
      </h2>
      <div className="mt-4 grid grid-cols-3 gap-2 text-center">
        {[[fmt(record.score), "Run score", "text-gold"], [`${record.res.filter((r) => r !== "out").length}/${PER_RUN}`, "Beaten", "text-pitch"], [`${record.time.toFixed(1)}s`, "Time", "text-cyan"]].map(([n, l, c]) => (
          <div key={l} className="border-4 border-edge bg-[#0b0822] py-2">
            <p className={`scoreboard text-3xl leading-none ${c}`}>{n}</p>
            <p className="pixel text-[7px] uppercase text-dim"><T>{l}</T></p>
          </div>
        ))}
      </div>
      <div className="mt-4"><StripCanvas res={record.res} goal={record.goal} /></div>
      <ul className="mt-4 grid gap-3">
        {questions.map((q, i) => {
          const r = record.res[i] ?? null, typed = snap?.typed[i];
          return (
            <li key={i} className="grid grid-cols-[30px_1fr] items-start gap-2">
              <IconCanvas r={r} />
              <p dir="auto" className="text-[15px] leading-snug text-muted">
                {q.q} <span className="text-chalk">{r ? q.a : "?"}</span>
                {r && r !== "beat" && <span className="text-dim"> ({typed ? <><T>{"you:"}</T> {typed}</> : <T>{"time ran out"}</T>})</span>}
                {r && snap && <span className="pixel ms-2 whitespace-nowrap text-[8px] text-gold">{snap.points[i] > 0 ? "+" : ""}{snap.points[i]} · {snap.times[i]?.toFixed(1)}s</span>}
              </p>
            </li>
          );
        })}
        {record.goal && (
          <li className="grid grid-cols-[30px_1fr] items-center gap-2">
            <IconCanvas r="goal" /><p className="text-[15px] text-muted"><T>{"Goal"}</T> <span className="pixel ms-2 text-[8px] text-gold">+{GOAL}</span></p>
          </li>
        )}
      </ul>
      <div className="mt-5 text-center">
        <button className="btn-primary" onClick={onNext} autoFocus>
          {runIndex < RUNS_A_DAY - 1 ? <><T>{"Next: run"}</T> {runIndex + 2}/{RUNS_A_DAY} ▶</> : <><T>{"See today's score"}</T> ▶</>}
        </button>
      </div>
    </div>
  );
}

/** Full time: the day's three runs, the total, a result to share, and when the next GOLAZO opens. */
function DayCard({ dayNo, day }: { dayNo: number; day: DayRecord }) {
  const total = day.runs.reduce((s, r) => s + r.score, 0);
  const share = `DAILY GOLAZO #${dayNo}\nTODAY ${fmt(total)}\n` + day.runs.map((r, i) => `RUN ${i + 1}  ${r.goal ? "GOAL   " : "TACKLED"}  ${fmt(r.score)}`).join("\n") + "\nplayrabona.app";
  const [copied, setCopied] = useState(false);
  const [left] = useState(() => Math.max(0, nextDayAt(dayNo) - Date.now()));
  return (
    <div className="card p-5 sm:p-6 anim-rise">
      <h2 className="pixel text-center text-base uppercase text-gold" style={{ textShadow: "3px 3px 0 #07051a" }}><T>{"Full time"}</T></h2>
      <div className="mt-4 border-4 border-edge bg-[#0b0822] p-3 text-center">
        <p className="pixel text-[8px] uppercase text-cyan"><T>{"Daily GOLAZO #"}</T>{dayNo} · <T>{"Today's score"}</T></p>
        <p className="scoreboard mt-2 text-6xl leading-none text-gold"><CountUp to={total} /></p>
      </div>
      <div className="mt-4 grid gap-3">
        {day.runs.map((r, i) => (
          <div key={i}>
            <div className="mb-1.5 flex items-center gap-2">
              <span className="pixel text-[8px] uppercase text-muted"><T>{"Run"}</T> {i + 1}</span>
              <span className={`pixel border-2 border-edge px-1.5 py-0.5 text-[7px] uppercase text-edge ${r.goal ? "bg-gold" : "bg-danger"}`}><T>{r.goal ? "Goal" : "Tackled"}</T></span>
              <span className="scoreboard ms-auto text-2xl leading-none text-gold">{fmt(r.score)}</span>
            </div>
            <StripCanvas res={r.res} goal={r.goal} />
          </div>
        ))}
      </div>
      <pre className="pixel mt-4 whitespace-pre-wrap border-4 border-dashed border-line-strong bg-[#0b0822] p-3 text-[9px] leading-loose text-chalk" dir="ltr">{share}</pre>
      <div className="mt-3 text-center">
        <button className="btn-primary" onClick={async () => { try { await navigator.clipboard.writeText(share); setCopied(true); setTimeout(() => setCopied(false), 1800); } catch { /* the text is there to copy by hand */ } }}>
          <T>{copied ? "Copied" : "Copy result"}</T>
        </button>
      </div>
      <p className="pixel mt-4 text-center text-[9px] uppercase text-muted"><T>{"Next GOLAZO in"}</T> <LiveCountdown ms={left} className="text-cyan" /></p>
    </div>
  );
}
