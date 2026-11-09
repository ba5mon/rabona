"use client";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { api, useApi } from "@/lib/api";
import type { ReportOption } from "@/lib/shared";
import { T } from "@/components/T";

const todayUtc = () => new Date().toISOString().slice(0, 10);

export default function ReportPage() {
  return (
    <Suspense fallback={<div className="card mx-auto h-72 max-w-2xl animate-pulse" />}>
      <Report />
    </Suspense>
  );
}

function Report() {
  const sp = useSearchParams();
  const [date, setDate] = useState(sp.get("date") ?? todayUtc());
  const [index, setIndex] = useState<number | null>(sp.get("q") !== null ? Number(sp.get("q")) : null);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const opts = useApi<{ options: ReportOption[] }>(`/api/report?date=${encodeURIComponent(date)}`);
  const options = opts.data?.options ?? [];
  useEffect(() => { if (index !== null && opts.data && !options.some((o) => o.index === index)) setIndex(null); }, [opts.data]); // eslint-disable-line react-hooks/exhaustive-deps

  async function send(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setErr(null);
    try {
      await api("/api/report", { method: "POST", json: { date, index, message } });
      setSent(true);
    } catch (e2) {
      setErr((e2 as Error).message);
    } finally {
      setBusy(false);
    }
  }

  if (sent) {
    return (
      <div className="card mx-auto max-w-xl p-8 text-center">
        <p className="pixel text-sm uppercase leading-relaxed text-pitch"><T>{"Thanks for the report!"}</T></p>
        <p className="mt-3 text-muted"><T>{"We'll check it. If a correct answer was marked wrong, we fix the question and everyone who gave that answer gets their points."}</T></p>
        <Link href="/" className="btn-primary mt-6"><T>{"Back to the game"}</T></Link>
      </div>
    );
  }

  return (
    <form onSubmit={send} className="mx-auto max-w-2xl space-y-5">
      <div>
        <h1 className="pixel text-xl uppercase leading-relaxed text-pitch"><T>{"Report a question"}</T></h1>
        <p className="mt-2 text-muted"><T>{"A correct answer marked wrong, a question that's out of date, a typo? Tell us and we'll fix it."}</T></p>
      </div>

      <label className="card block p-5 text-sm text-muted"><T>{"Which day's game?"}</T>
        <input type="date" value={date} max={todayUtc()} onChange={(e) => { setDate(e.target.value); setIndex(null); }}
          className="input-pitch mt-2 !w-56 !py-2 !text-base" />
      </label>

      <fieldset className="card p-5">
        <legend className="sr-only"><T>{"Which question?"}</T></legend>
        <p className="text-sm text-muted"><T>{"Which question?"}</T></p>
        {opts.loading && !opts.data && <div className="mt-3 h-24 animate-pulse" />}
        {opts.data && options.length === 0 && (
          <p className="mt-3 text-sm text-dim">{date === todayUtc() ? <T>{"Answer today's questions first: you can report each one once you've played it."}</T> : <T>{"No game that day."}</T>}</p>
        )}
        <div className="mt-3 space-y-2">
          {options.map((o) => (
            <label key={o.index} className={`flex cursor-pointer gap-3 border-4 p-3 ${index === o.index ? "border-pitch bg-pitch/10" : "border-edge bg-[#0b0822]"}`}>
              <input type="radio" name="q" className="mt-1" checked={index === o.index} onChange={() => setIndex(o.index)} />
              <span>
                <span className="block font-semibold">Q{o.index + 1}. {o.text}</span>
                {o.submitted !== null && (
                  <span className="block text-sm text-muted">
                    <T>{"You answered \""}</T>{o.submitted}<T>{"\" ·"}</T> <span className={o.correct ? "text-pitch" : "text-danger"}><T>{"marked"}</T> {o.correct ? <T>{"right"}</T> : <T>{"wrong"}</T>}</span>
                  </span>
                )}
              </span>
            </label>
          ))}
          <label className={`flex cursor-pointer gap-3 border-4 p-3 ${index === null ? "border-pitch bg-pitch/10" : "border-edge bg-[#0b0822]"}`}>
            <input type="radio" name="q" className="mt-1" checked={index === null} onChange={() => setIndex(null)} />
            <span className="font-semibold"><T>{"Something else"}</T></span>
          </label>
        </div>
      </fieldset>

      <label className="card block p-5 text-sm text-muted"><T>{"What's wrong?"}</T>
        <textarea value={message} maxLength={600} onChange={(e) => setMessage(e.target.value)} required
          className="input-pitch mt-2 h-32 w-full !text-base" />
      </label>

      {err && <p className="text-danger">{err}</p>}
      <button className="btn-primary" disabled={busy || message.trim().length < 5}>{busy ? <T>{"Sending…"}</T> : <T>{"Send report"}</T>}</button>
    </form>
  );
}
