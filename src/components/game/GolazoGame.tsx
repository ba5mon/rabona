"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { createGolazo, type Callout, type Snapshot, type Verdict } from "@/lib/golazo/engine";
import { drawIcon, drawStrip, type Outcome } from "@/lib/golazo/scene";
import { GOAL, PER_RUN, RUNS_A_DAY, SECONDS, SPARE, type Result } from "@/lib/golazo/rules";
import type { DayState, GolazoRow, RunSummary, ShownQuestion, Suggestion } from "@/server/golazo";
import { MuteButton, ShotClock, Typewriter, CountUp } from "@/components/game/GameRunner";
import { LiveCountdown } from "@/components/Countdown";
import { PixelIcon } from "@/components/PixelIcon";
import { T } from "@/components/T";
import { useT } from "@/components/I18n";
import { api, useApi } from "@/lib/api";
import { unlockAudio } from "@/lib/sfx";
import { GameKeyboard } from "@/components/game/GameKeyboard";
import { ScoreBoard, Segments } from "@/components/ScoreBoard";

type View = "loading" | "intro" | "play" | "runover" | "day" | "error";
type Started = { run: number; stage: number; hearts: number; res: Result[]; points: number[]; secs: number[]; score: number; question: ShownQuestion };
type Answered = Verdict & { stage: number; hearts: number; score: number; done: boolean; goal: boolean; next: ShownQuestion | null; run: RunSummary | null; runsLeft: number };
const fmt = (n: number) => n.toLocaleString("en");
/** "Daily GOLAZO #3"; before launch day (admins testing) "Daily GOLAZO · test". */
const dayLabel = (n: number) => (n > 0 ? <><T>{"Daily GOLAZO #"}</T>{n}</> : <><T>{"Daily GOLAZO"}</T> · <T>{"test"}</T></>);

/**
 * DAILY GOLAZO, laid out like DAILY RABONA's game screen: the LED scoreboard, the pitch, the dialog card under it
 * (the question with the shot clock, then what happened, then the run's card), and the tables below. The server
 * sends each question, checks each answer and keeps the score (src/server/golazo.ts); a reload carries on where
 * you were.
 */
export function GolazoGame() {
  const tr = useT();
  const canvas = useRef<HTMLCanvasElement>(null);
  const engine = useRef<ReturnType<typeof createGolazo> | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const [state, setState] = useState<DayState | null>(null);
  const [view, setView] = useState<View>("loading");
  const [snap, setSnap] = useState<Snapshot | null>(null);
  const [question, setQuestion] = useState<ShownQuestion | null>(null);
  const [runNo, setRunNo] = useState(0);
  const [summary, setSummary] = useState<RunSummary | null>(null);
  const pendingSummary = useRef<RunSummary | null>(null);
  const [callout, setCallout] = useState<(Callout & { id: number }) | null>(null);
  const [shake, setShake] = useState(false);
  const [answer, setAnswer] = useState("");
  const [suggest, setSuggest] = useState<Suggestion | null>(null); // a "Did you mean …?" waiting for yes or no
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [boardKey, setBoardKey] = useState(0);
  const sending = useRef(false);
  // Phones get the in-game keyboard, so their own keyboard doesn't cover the pitch and the clock. "Phone keyboard"
  // switches back (remembered on this device).
  const [ownKb, setOwnKb] = useState(false);
  const [touch, setTouch] = useState(false);
  useEffect(() => {
    let phoneKb = false;
    try { phoneKb = localStorage.getItem("golazo-kb") === "phone"; } catch { /* no storage: the default */ }
    const coarse = window.matchMedia("(pointer: coarse)").matches;
    setTouch(coarse); setOwnKb(coarse && !phoneKb);
  }, []);
  const switchToPhoneKeyboard = () => {
    try { localStorage.setItem("golazo-kb", "phone"); } catch { /* just for now, then */ }
    setOwnKb(false); setTimeout(() => input.current?.focus({ preventScroll: true }), 0);
  };
  const switchToGameKeyboard = () => {
    try { localStorage.removeItem("golazo-kb"); } catch { /* just for now, then */ }
    input.current?.blur(); setOwnKb(true);
  };

  const loadState = useCallback(async () => {
    const s = await api<DayState>("/api/golazo?state=1");
    setState(s);
    return s;
  }, []);

  // Send an answer (empty = out of time) and play out the verdict. A close spelling comes back as "Did you mean …?"
  // (the clock stays stopped); `confirm` answers it: true takes the suggestion, false keeps what was typed.
  const send = useCallback(async (text: string, confirm?: boolean) => {
    if (sending.current || !question) return;
    sending.current = true; setBusy(true);
    engine.current?.checking();
    try {
      const r = await api<Answered | { suggest: Suggestion }>("/api/golazo", { method: "POST", json: { action: "answer", text, qid: question.id, confirm } });
      if ("suggest" in r) { setSuggest(r.suggest); return; }
      setSuggest(null);
      if (r.next) setQuestion(r.next);
      pendingSummary.current = r.run;
      engine.current?.resolve(r);
    } catch (e) {
      setErr((e as Error).message); setView("error");
    } finally { sending.current = false; setBusy(false); }
  }, [question]);
  const sendRef = useRef(send);
  sendRef.current = send;
  // What's in the box right now: when the clock runs out it's sent as it is (the server still allows a little grace),
  // so a right answer typed at the buzzer counts instead of being thrown away as "Time's up".
  const answerRef = useRef("");
  answerRef.current = answer;

  useEffect(() => {
    const e = createGolazo(canvas.current!, {
      change: setSnap,
      callout: (c) => {
        setCallout({ ...c, id: Date.now() });
        if (c.tone === "bad") { setShake(true); setTimeout(() => setShake(false), 420); }
      },
      runOver: () => {
        setSummary(pendingSummary.current); setView("runover"); setBoardKey((k) => k + 1);
        loadState().catch(() => {});
      },
      timeout: () => { sendRef.current(answerRef.current); },
    });
    engine.current = e;
    // Today: what's been played, and a run to carry on with if the page was reloaded mid-run.
    loadState().then((s) => {
      if (s.current) {
        setRunNo(s.current.run); setQuestion(s.current.question); setView("play");
        e.start({ ...s.current, msLeft: s.current.question.msLeft });
        if (s.current.pending) { e.checking(); setSuggest(s.current.pending); } // back with a "Did you mean …?" still open
      } else setView(s.runs.length >= RUNS_A_DAY ? "day" : "intro");
    }).catch((x) => { setErr((x as Error).message); setView("error"); });
    return () => { e.destroy(); engine.current = null; };
  }, [loadState]);

  // Game keyboard: keep the scoreboard, the pitch, the question and the keys on one screen.
  const top = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!ownKb || view !== "play" || snap?.phase !== "ask" || !top.current) return;
    const header = document.querySelector<HTMLElement>(".site-header")?.offsetHeight ?? 0;
    window.scrollTo({ top: top.current.getBoundingClientRect().top + window.scrollY - header - 8, behavior: "smooth" });
  }, [ownKb, view, snap?.phase, snap?.stage]);

  // A new question: empty box, focused.
  useEffect(() => {
    if (snap?.phase === "ask") { setAnswer(""); if (!ownKb) input.current?.focus({ preventScroll: true }); }
  }, [snap?.phase, snap?.stage]); // eslint-disable-line react-hooks/exhaustive-deps

  const kickOff = async () => {
    unlockAudio(); setBusy(true); setCallout(null);
    try {
      const r = await api<Started>("/api/golazo", { method: "POST", json: { action: "start" } });
      setRunNo(r.run); setQuestion(r.question); setView("play");
      engine.current?.start({ ...r, msLeft: r.question.msLeft });
    } catch (e) { setErr((e as Error).message); setView("error"); }
    finally { setBusy(false); }
  };
  const afterRun = () => {
    engine.current?.idle();
    setView((state?.runs.length ?? 0) >= RUNS_A_DAY ? "day" : "intro");
  };

  const s = snap;
  const playing = view === "play" && !!s && s.phase !== "idle";
  const beaten = playing ? s!.results.filter((r) => r !== "out").length : 0;
  const hearts = playing ? s!.hearts : SPARE;
  const nextRun = Math.min(state?.runs.length ?? 0, RUNS_A_DAY - 1);
  const shownRun = view === "play" || view === "runover" ? runNo : nextRun;

  return (
    <div ref={top} className="mx-auto max-w-2xl">
      {/* LED scoreboard */}
      <div className="mb-3 flex items-stretch gap-2">
        <div className="flex flex-1 items-center justify-between gap-3 border-4 border-edge bg-[#0b0822] px-3 py-1.5">
          <div>
            <p className="pixel text-[7px] uppercase text-dim"><T>{"Score"}</T></p>
            <p className="scoreboard text-3xl leading-none text-gold">{String(playing ? s!.score : 0).padStart(3, "0")}</p>
          </div>
          <div className="text-center">
            <p className="pixel text-[7px] uppercase text-dim"><T>{"Beaten"}</T></p>
            <p className="scoreboard text-3xl leading-none text-pitch">{beaten}/{PER_RUN}</p>
          </div>
          <div className="text-center">
            <p className="pixel text-[7px] uppercase text-dim"><T>{"Run"}</T></p>
            <p className="scoreboard text-3xl leading-none text-cyan">{shownRun + 1}/{RUNS_A_DAY}</p>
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
        {view === "loading" && <div className="card h-40 animate-pulse" />}

        {view === "error" && (
          <div className="card p-6 text-center">
            <p className="pixel text-sm uppercase text-danger"><T>{"VAR check failed"}</T></p>
            <p className="mt-3 text-muted">{err}</p>
            <button className="btn-primary mt-5" onClick={() => window.location.reload()}><T>{"Try again"}</T></button>
          </div>
        )}

        {view === "intro" && state && (
          <div className="card p-5 text-center sm:p-6 anim-rise">
            <p className="pixel text-[9px] uppercase text-cyan">{dayLabel(state.dayNo)}</p>
            <h1 className="pixel mt-3 text-lg uppercase leading-relaxed sm:text-xl">
              <T>{"Run"}</T> {nextRun + 1} <T>{"of"}</T> {RUNS_A_DAY}
            </h1>
            {state.runs.length > 0 && <p className="mt-2 text-muted"><T>{"Today so far:"}</T> <span className="scoreboard text-gold">{fmt(state.total)}</span></p>}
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
            <button className="btn-primary mt-5" onClick={kickOff} disabled={busy} autoFocus>
              <span className="blink">▶</span> <T>{"Kick off"}</T>
            </button>
          </div>
        )}

        {view === "play" && s && s.phase === "checking" && question && suggest && (
          <div className="card p-5 text-center anim-rise" role="alertdialog" aria-labelledby="dym">
            <p className="text-muted"><T>{"You said"}</T> <span className="text-chalk"><T>{"\""}</T>{suggest.submitted}<T>{"\""}</T></span></p>
            <p id="dym" className="pixel mt-4 text-[10px] uppercase text-cyan"><T>{"Did you mean"}</T></p>
            <p className="display mt-2 text-2xl font-bold leading-snug sm:text-3xl">{suggest.suggestion}?</p>
            <p className="mt-2 text-sm text-dim"><T>{"The clock is stopped. Yes takes this answer; no keeps what you typed."}</T></p>
            <div className="mt-4 flex flex-wrap justify-center gap-2">
              <button className="btn-primary" autoFocus disabled={busy} onClick={() => send(suggest.submitted, true)}><T>{"Yes, that's it"}</T></button>
              <button className="btn-ghost" disabled={busy} onClick={() => send(suggest.submitted, false)}><T>{"No"}</T></button>
            </div>
          </div>
        )}

        {view === "play" && s && (s.phase === "ask" || s.phase === "checking") && question && !suggest && (
          <form key={question.id} className={`card sm:p-5 ${ownKb ? "!p-3" : "p-4"}`}
            onSubmit={(e) => { e.preventDefault(); if (answer.trim() && s.phase === "ask") send(answer); }}>
            <ShotClock deadline={s.phase === "ask" ? s.deadline : Date.now() + 1} duration={SECONDS * 1000} />
            {/* with the game keyboard the scoreboard above already shows the run and the defenders beaten */}
            <div className={`mt-3 flex-wrap items-center gap-2 ${ownKb ? "hidden" : "flex"}`}>
              <span className="chip !text-pitch"><T>{"Defender"}</T> {question.stage + 1}/{PER_RUN} · <T>{question.topic}</T></span>
              <span className="chip"><T>{"Run"}</T> {runNo + 1}/{RUNS_A_DAY}</span>
            </div>
            {/* dir="auto": the questions are in English for now, so they read left to right inside the Arabic page too. */}
            <h1 dir="auto" className={`display font-bold leading-snug sm:text-3xl ${ownKb ? "mt-2 text-xl" : "mt-3 text-2xl"}`}><Typewriter text={question.q} /></h1>
            <label htmlFor="golazo-answer" className="sr-only"><T>{"Your answer"}</T></label>
            <div className={`flex gap-2 ${ownKb ? "mt-2" : "mt-4"}`}>
              <div className="relative flex-1">
                <span className="pixel pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-xs text-pitch"><T>{">"}</T></span>
                <input id="golazo-answer" ref={input} className={`input-pitch !pl-8 ${ownKb ? "caret-transparent" : ""}`} value={answer} maxLength={80} disabled={s.phase !== "ask"}
                  readOnly={ownKb} inputMode={ownKb ? "none" : undefined}
                  onChange={(e) => setAnswer(e.target.value)} placeholder={tr("your answer")} autoComplete="off"
                  autoCorrect="off" autoCapitalize="words" spellCheck={false} enterKeyHint="go" />
              </div>
              {!ownKb && <button type="submit" className="btn-primary shrink-0" disabled={!answer.trim() || s.phase !== "ask" || busy}><T>{"Dribble"}</T></button>}
            </div>
            {ownKb ? (
              <GameKeyboard disabled={s.phase !== "ask" || busy} canSubmit={!!answer.trim() && s.phase === "ask" && !busy}
                onKey={(k) => setAnswer((a) => (a.length >= 80 || (k === " " && (!a || a.endsWith(" "))) ? a : a + k))}
                onBack={() => setAnswer((a) => a.slice(0, -1))}
                onSubmit={() => { if (answer.trim()) send(answer); }}
                onPhoneKeyboard={switchToPhoneKeyboard} />
            ) : (
              <p className="mt-2 text-sm text-dim">
                <T>{"Accents, nicknames and small typos count. One answer per defender."}</T>
                {touch && <> <button type="button" className="underline decoration-dotted underline-offset-4 hover:text-chalk" onPointerDown={(e) => { e.preventDefault(); switchToGameKeyboard(); }}><T>{"Game keyboard"}</T></button></>}
              </p>
            )}
          </form>
        )}

        {view === "play" && s && !["ask", "checking", "idle"].includes(s.phase) && s.last && (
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
                <p className="scoreboard mt-2 text-5xl leading-none text-danger">−{Math.abs(s.last.points)}</p>
              </>
            )}
          </div>
        )}

        {view === "runover" && summary && <RunCard run={summary} runIndex={runNo} onNext={afterRun} />}

        {view === "day" && state && <DayCard state={state} />}
      </div>

      <GolazoBoard refresh={boardKey} />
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
function RunCard({ run, runIndex, onNext }: { run: RunSummary; runIndex: number; onNext: () => void }) {
  const tackledAt = run.res.indexOf("out");
  return (
    <div className="card p-5 sm:p-6 anim-rise">
      <h2 className={`pixel text-center text-base uppercase leading-relaxed ${run.goal ? "text-gold" : "text-danger"}`} style={{ textShadow: "3px 3px 0 #07051a" }}>
        {run.goal ? <><T>{"GOLAZO!"}</T> <T>{"Run"}</T> {runIndex + 1} <T>{"done"}</T></> : <><T>{"Tackled at defender"}</T> {tackledAt + 1}</>}
      </h2>
      <div className="mt-4 grid grid-cols-3 gap-2 text-center">
        {[[fmt(run.score), "Run score", "text-gold"], [`${run.res.filter((r) => r !== "out").length}/${PER_RUN}`, "Beaten", "text-pitch"], [`${run.time.toFixed(1)}s`, "Time", "text-cyan"]].map(([n, l, c]) => (
          <div key={l} className="border-4 border-edge bg-[#0b0822] py-2">
            <p className={`scoreboard text-3xl leading-none ${c}`}>{n}</p>
            <p className="pixel text-[7px] uppercase text-dim"><T>{l}</T></p>
          </div>
        ))}
      </div>
      <div className="mt-4"><StripCanvas res={run.res} goal={run.goal} /></div>
      <ul className="mt-4 grid gap-3">
        {run.questions.map((q, i) => {
          const r = run.res[i] ?? null;
          return (
            <li key={i} className="grid grid-cols-[30px_1fr] items-start gap-2">
              <IconCanvas r={r} />
              <p dir="auto" className="text-[15px] leading-snug text-muted">
                {q.q} <span className="text-chalk">{q.a ?? "?"}</span>
                {r && r !== "beat" && <span className="text-dim"> ({q.typed ? <><T>{"you:"}</T> {q.typed}</> : <T>{"time ran out"}</T>})</span>}
                {r && q.points !== null && <span className="pixel ms-2 whitespace-nowrap text-[8px] text-gold">{q.points > 0 ? "+" : ""}{q.points} · {q.secs?.toFixed(1)}s</span>}
              </p>
            </li>
          );
        })}
        {run.goal && (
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
function DayCard({ state }: { state: DayState }) {
  const share = `DAILY GOLAZO ${state.dayNo > 0 ? `#${state.dayNo}` : "TEST"}\nTODAY ${fmt(state.total)}\n` + state.runs.map((r, i) => `RUN ${i + 1}  ${r.goal ? "GOAL   " : "TACKLED"}  ${fmt(r.score)}`).join("\n") + "\nplayrabona.app";
  const [copied, setCopied] = useState(false);
  return (
    <div className="card p-5 sm:p-6 anim-rise">
      <h2 className="pixel text-center text-base uppercase text-gold" style={{ textShadow: "3px 3px 0 #07051a" }}><T>{"Full time"}</T></h2>
      <div className="mt-4 border-4 border-edge bg-[#0b0822] p-3 text-center">
        <p className="pixel text-[8px] uppercase text-cyan">{dayLabel(state.dayNo)} · <T>{"Today's score"}</T></p>
        <p className="scoreboard mt-2 text-6xl leading-none text-gold"><CountUp to={state.total} /></p>
      </div>
      <div className="mt-4 grid gap-3">
        {state.runs.map((r, i) => (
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
      <p className="pixel mt-4 text-center text-[9px] uppercase text-muted"><T>{"Next GOLAZO in"}</T> <LiveCountdown ms={state.nextDayIn} className="text-cyan" /></p>
    </div>
  );
}

/** The tables: Today (the day's total of up to three runs) and All-time (each player's best day). */
function GolazoBoard({ refresh }: { refresh: number }) {
  const [period, setPeriod] = useState<"daily" | "alltime">("daily");
  const board = useApi<{ rows: GolazoRow[]; you: GolazoRow | null; players: number }>(`/api/golazo?board=${period}`);
  const reload = board.reload;
  useEffect(() => { if (refresh) reload(); }, [refresh, reload]);
  const entry = (r: GolazoRow) => ({ ...r, cells: [r.goals] });
  return (
    <section className="mt-8 space-y-3">
      <h2 className="pixel text-center text-sm uppercase leading-relaxed text-gold"><T>{"Daily GOLAZO high scores"}</T></h2>
      <Segments items={[{ id: "daily", label: "Today" }, { id: "alltime", label: "All-time" }] as const} value={period} onChange={setPeriod} tone="gold" />
      {board.loading && !board.data && <div className="board h-40 animate-pulse" />}
      {board.data && (
        <ScoreBoard cols={[{ label: "Goals" }]} rows={board.data.rows.map(entry)} you={board.data.you ? entry(board.data.you) : null}
          empty={<p className="text-muted"><T>{"No scores yet. Be the first!"}</T></p>} />
      )}
      <p className="text-xs text-dim"><T>{"Everyone gets the same 15 questions each day. Answers are checked and timed on our server. Today's table adds up your three runs; All-time shows each player's best day."}</T></p>
    </section>
  );
}
