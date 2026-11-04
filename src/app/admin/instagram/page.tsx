"use client";
import Link from "next/link";
import { useMemo, useState } from "react";
import { api, useApi } from "@/lib/api";
import { TIER_BY_ID, type RarityId } from "@/lib/shared";

interface Media { id: string; caption: string; permalink: string; thumbnail: string; timestamp: string }
interface PostLink { questionId: string; enabled: boolean; caption: string; permalink: string }
interface LogRow { at: number; mediaId: string; username: string; comment: string; reply: string | null; outcome: string }
interface State {
  enabled: boolean; paused: boolean; media: Media[]; mediaError: string | null; queue: number;
  posts: Record<string, PostLink>; log: LogRow[]; questions: { id: string; text: string; answers: number }[];
}
interface Grade { outcome: "correct" | "wrong" | "skip"; reason?: string; tier?: RarityId; reply?: string }

export default function AdminInstagramPage() {
  const st = useApi<State>("/api/admin/instagram");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  if (st.error) {
    return (
      <div className="card mx-auto max-w-lg p-8 text-center">
        <p className="pixel text-sm uppercase text-danger">{st.error.status === 403 ? "Admins only" : "Sign in first"}</p>
        <p className="mt-2 text-muted">{st.error.message}</p>
        <Link href="/login?callbackUrl=/admin/instagram" className="btn-primary mt-5">Sign in</Link>
      </div>
    );
  }
  const s = st.data;
  if (!s) return <div className="card h-72 animate-pulse" />;

  async function run<T>(fn: () => Promise<T>, ok: (r: T) => string) {
    setMsg(null);
    try { const r = await fn(); setMsg({ ok: true, text: ok(r) }); st.reload(); } catch (e) { setMsg({ ok: false, text: (e as Error).message }); }
  }

  return (
    <div className="space-y-6">
      <section className="card flex flex-wrap items-center justify-between gap-4 p-5">
        <div>
          <p className="pixel text-xs uppercase leading-relaxed text-pitch">Instagram auto-replies</p>
          <p className="mt-1 text-sm text-muted">
            {!s.enabled ? "Not connected yet: set IG_ACCESS_TOKEN, IG_APP_SECRET and IG_VERIFY_TOKEN on Render." :
              s.paused ? "Paused: no replies are being sent." : `On. ${s.queue ? `${s.queue} replies waiting to send.` : "Replies go out a few seconds apart."}`}
          </p>
        </div>
        {s.enabled && (
          <button className={s.paused ? "btn-primary" : "btn-ghost"} onClick={() => run(() => api("/api/admin/instagram", { method: "PATCH", json: { paused: !s.paused } }), () => (s.paused ? "Resumed." : "Paused."))}>
            {s.paused ? "Resume replies" : "Pause all replies"}
          </button>
        )}
      </section>
      {msg && <p className={`text-sm ${msg.ok ? "text-pitch" : "text-danger"}`}>{msg.text}</p>}

      <Tester questions={s.questions} />

      <section className="card p-5">
        <p className="text-xs font-bold uppercase tracking-[.2em] text-muted">Your posts</p>
        <p className="mt-1 text-sm text-dim">Link each question post to its quiz question. Only linked, switched-on posts get replies. Comments you already answered are always skipped.</p>
        {s.mediaError && <p className="mt-3 text-sm text-danger">{s.mediaError}</p>}
        {s.enabled && !s.media.length && !s.mediaError && <p className="mt-3 text-sm text-muted">No posts found.</p>}
        <ul className="mt-4 divide-y divide-line">
          {s.media.map((m) => <PostRow key={m.id} m={m} link={s.posts[m.id]} questions={s.questions} run={run} />)}
        </ul>
      </section>

      <section className="card p-5">
        <p className="text-xs font-bold uppercase tracking-[.2em] text-muted">Recent comments</p>
        {!s.log.length && <p className="mt-2 text-sm text-muted">Nothing yet.</p>}
        <ul className="mt-3 space-y-3">
          {s.log.map((l, i) => (
            <li key={i} className="text-sm">
              <p><span className="text-dim">{new Date(l.at).toLocaleString()}</span> · <b className="text-chalk">@{l.username || "someone"}</b>: {l.comment}</p>
              <p className={l.reply ? "text-pitch" : "text-dim"}>{l.reply ? `↳ ${l.reply}` : `↳ ${l.outcome}`}</p>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

function QuestionPicker({ value, onChange, questions }: { value: string; onChange: (id: string) => void; questions: State["questions"] }) {
  const [filter, setFilter] = useState("");
  const shown = useMemo(() => {
    const f = filter.trim().toLowerCase();
    return (f ? questions.filter((q) => q.text.toLowerCase().includes(f) || q.id.includes(f)) : questions).slice(0, 200);
  }, [filter, questions]);
  return (
    <div className="flex min-w-0 flex-1 flex-col gap-2">
      <input className="input-pitch !py-2 !text-sm" placeholder="Search questions (e.g. Barcelona)" value={filter} onChange={(e) => setFilter(e.target.value)} aria-label="Search questions" />
      <select className="input-pitch !py-2 !text-sm" value={value} onChange={(e) => onChange(e.target.value)} aria-label="Question">
        <option value="">— not a question post —</option>
        {value && !shown.some((q) => q.id === value) && <option value={value}>{questions.find((q) => q.id === value)?.text ?? value}</option>}
        {shown.map((q) => <option key={q.id} value={q.id}>{q.text}</option>)}
      </select>
    </div>
  );
}

function PostRow({ m, link, questions, run }: { m: Media; link?: PostLink; questions: State["questions"]; run: <T>(fn: () => Promise<T>, ok: (r: T) => string) => Promise<void> }) {
  const [qid, setQid] = useState(link?.questionId ?? "");
  const [on, setOn] = useState(link?.enabled ?? true);
  const dirty = qid !== (link?.questionId ?? "") || on !== (link?.enabled ?? true);
  const save = () => run(() => api("/api/admin/instagram", { method: "POST", json: { mediaId: m.id, questionId: qid || null, enabled: on, caption: m.caption, permalink: m.permalink } }), () => (qid ? "Post linked." : "Post unlinked."));
  return (
    <li className="flex flex-wrap gap-4 py-4">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {m.thumbnail ? <img src={m.thumbnail} alt="" className="size-20 shrink-0 border-4 border-edge object-cover" /> : <div className="size-20 shrink-0 border-4 border-edge bg-card-2" />}
      <div className="min-w-0 flex-1 space-y-2">
        <p className="line-clamp-2 text-sm text-muted">{m.caption || "(no caption)"} <a href={m.permalink} target="_blank" rel="noreferrer" className="underline">open</a></p>
        <div className="flex flex-wrap items-start gap-2">
          <QuestionPicker value={qid} onChange={setQid} questions={questions} />
          <label className="flex items-center gap-2 pt-2 text-sm"><input type="checkbox" checked={on} onChange={(e) => setOn(e.target.checked)} /> Auto-reply</label>
        </div>
        <div className="flex flex-wrap gap-2">
          <button className="btn-primary !py-2 !text-[10px]" disabled={!dirty} onClick={save}>Save</button>
          {link?.enabled && !dirty && (
            <button className="btn-ghost !py-2 !text-[10px]"
              onClick={() => run(() => api<{ seen: number; alreadyAnswered: number; queued: number }>("/api/admin/instagram/backfill", { method: "POST", json: { mediaId: m.id } }),
                (r) => `${r.seen} comments checked: ${r.alreadyAnswered} you'd already answered, ${r.queued} replies queued.`)}>
              Reply to past comments
            </button>
          )}
        </div>
      </div>
    </li>
  );
}

function Tester({ questions }: { questions: State["questions"] }) {
  const [qid, setQid] = useState("");
  const [comment, setComment] = useState("");
  const [res, setRes] = useState<Grade | null>(null);
  const [err, setErr] = useState<string | null>(null);
  async function test(e: React.FormEvent) {
    e.preventDefault();
    setErr(null);
    try { setRes(await api<Grade>("/api/admin/instagram/test", { method: "POST", json: { questionId: qid, comment } })); } catch (e2) { setErr((e2 as Error).message); setRes(null); }
  }
  return (
    <form onSubmit={test} className="card space-y-3 p-5">
      <p className="text-xs font-bold uppercase tracking-[.2em] text-muted">Try a comment</p>
      <QuestionPicker value={qid} onChange={setQid} questions={questions} />
      <div className="flex flex-wrap gap-2">
        <input className="input-pitch !w-auto min-w-0 flex-1 !py-2 !text-base" placeholder="e.g. Laudrup, Figo 🔥 @friend" value={comment} onChange={(e) => setComment(e.target.value)} aria-label="Comment" />
        <button className="btn-primary !py-2" disabled={!qid || !comment.trim()}>Test</button>
      </div>
      {err && <p className="text-sm text-danger">{err}</p>}
      {res && (
        <p className="text-sm">
          {res.outcome === "skip" ? <span className="text-dim">No reply ({res.reason}).</span> : (
            <>
              <span style={{ color: res.tier ? TIER_BY_ID[res.tier].color : undefined }} className={res.outcome === "wrong" ? "text-danger" : ""}>
                {res.outcome === "wrong" ? "Wrong" : TIER_BY_ID[res.tier!].label}
              </span>
              <span className="text-chalk"> · Reply: {res.reply}</span>
            </>
          )}
        </p>
      )}
    </form>
  );
}
