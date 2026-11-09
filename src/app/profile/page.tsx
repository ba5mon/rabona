"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { KitAvatar } from "@/components/KitAvatar";
import { PlayerAvatar } from "@/components/PlayerAvatar";
import { signOut } from "next-auth/react";
import { useAccount } from "@/lib/account";
import { api, useApi } from "@/lib/api";
import { FOUNDER, FREE_COLORS, FREE_PATTERNS, KIT_COLORS, MAX_SCORE, PATTERNS, PLANS, RARITY_TIERS, decodeAvatar, encodeAvatar, type Avatar, type ProfilePayload } from "@/lib/shared";
import { VipBadge } from "@/components/VipBadge";
import { AWARD_NAMES, TrophyBadge, TrophyBadges } from "@/components/TrophyBadge";
import { Reminders } from "@/components/Reminders";
import { FriendRequestsList, FriendSearch } from "@/components/FriendFinder";
import { T } from "@/components/T";
import { useLang, useT } from "@/components/I18n";
import { PixelIcon } from "@/components/PixelIcon";

function Tile({ label, value, sub }: { label: string; value: React.ReactNode; sub?: string }) {
  return (
    <div className="card p-4">
      <p className="text-[.7rem] font-bold uppercase tracking-[.18em] text-muted"><T>{label}</T></p>
      <p className="scoreboard mt-1 text-2xl font-bold">{value}</p>
      {sub && <p className="text-xs text-dim">{sub}</p>}
    </div>
  );
}

const PROVIDER_LABEL: Record<string, string> = { google: "Google", dev: "local test sign-in" };

function AccountPanel() {
  const { data: a } = useAccount();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  if (!a) return <div className="card h-28 animate-pulse" />;

  async function manage() {
    setBusy(true);
    setErr(null);
    try {
      const { url } = await api<{ url: string }>("/api/billing/portal", { method: "POST" });
      window.location.href = url;
    } catch (e) {
      setErr((e as Error).message);
      setBusy(false);
    }
  }

  if (!a.signedIn) {
    return (
      <section className="card flex flex-wrap items-center justify-between gap-4 p-5">
        <div>
          <p className="pixel text-xs uppercase leading-relaxed text-gold"><T>{"Playing as a guest"}</T></p>
          <p className="text-sm text-muted"><T>{"Sign in with Google to keep your streak on every device and unlock Unlimited. Today's progress comes with you."}</T></p>
        </div>
        <Link href="/login?callbackUrl=/profile" className="btn-primary"><T>{"Sign in"}</T></Link>
      </section>
    );
  }
  const sub = a.subscription;
  const renews = sub?.renewsAt ? new Date(sub.renewsAt).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" }) : null;
  return (
    <section className="card grid gap-5 p-5 sm:grid-cols-2">
      <div>
        <p className="text-xs font-bold uppercase tracking-[.18em] text-muted"><T>{"Account"}</T></p>
        <p className="mt-1 font-semibold">{a.name ?? a.email}</p>
        <p className="text-sm text-muted">{a.email && a.name ? `${a.email} · ` : ""}<T>{"via"}</T> {PROVIDER_LABEL[a.provider ?? ""] ?? a.provider}</p>
        <button className="mt-3 text-sm font-semibold text-muted underline hover:text-chalk" onClick={() => signOut({ redirectTo: "/" })}><T>{"Sign out"}</T></button>
      </div>
      <div>
        <p className="text-xs font-bold uppercase tracking-[.18em] text-muted"><T>{"RABONA Unlimited"}</T></p>
        {sub?.paymentFailed && (
          <div className="mt-2 rounded-xl border border-danger/40 bg-danger/10 px-3 py-2 text-sm text-danger">
            <T>{"Your last renewal payment failed. Update your card to keep Unlimited."}</T>
            <button className="ml-1 font-semibold underline" onClick={manage} disabled={busy}><T>{"Update payment method"}</T></button>
          </div>
        )}
        {a.lifetime ? (
          <>
            <p className="mt-1 font-semibold text-gold"><T>{"Founder's Pass · lifetime"}</T></p>
            <p className="text-sm text-muted"><T>{"Unlimited for life. Thanks for being one of the first"}</T> {FOUNDER.limit}!</p>
            {sub?.active && !sub.cancelAtPeriodEnd && !sub.test && (
              <p className="mt-2 rounded-xl border border-gold/40 bg-gold/10 px-3 py-2 text-sm text-gold">
                <T>{"You still have a"}</T> {sub.plan} <T>{"subscription."}</T> <button className="font-semibold underline" onClick={manage} disabled={busy}><T>{"Cancel it in Manage billing"}</T></button> <T>{"so you aren't charged again."}</T>
              </p>
            )}
            <Link href="/unlimited" className="btn-primary mt-3 !py-2 text-sm"><T>{"Play Unlimited"}</T></Link>
          </>
        ) : sub?.active ? (
          <>
            <p className="mt-1 font-semibold text-gold"><T>{"Active"}</T>{sub.test ? <T>{" (test, no charge)"}</T> : ""}</p>
            <p className="text-sm text-muted">{sub.cancelAtPeriodEnd ? `Ends ${renews}` : `Renews ${renews}`} · {PLANS[sub.plan].price}/{PLANS[sub.plan].per}</p>
            <div className="mt-3 flex flex-wrap gap-2">
              <Link href="/unlimited" className="btn-primary !py-2 text-sm"><T>{"Play Unlimited"}</T></Link>
              <button className="btn-ghost !py-2 text-sm" onClick={manage} disabled={busy}>{sub.test ? <T>{"Cancel test subscription"}</T> : <T>{"Manage billing"}</T>}</button>
            </div>
            {a.billing.founder.enabled && a.billing.founder.left > 0 && (
              <p className="mt-3 text-sm text-muted">
                <Link href="/unlimited?founder=1" className="font-semibold text-gold underline"><T>{"Switch to the Founder's Pass"}</T></Link>: {FOUNDER.price} <T>{"once for lifetime Unlimited, only"}</T> {a.billing.founder.left} <T>{"of"}</T> {FOUNDER.limit} <T>{"left."}</T>
              </p>
            )}
          </>
        ) : a.voucherUntil ? (
          <>
            <p className="mt-1 font-semibold text-gold"><T>{"Active (voucher)"}</T></p>
            <p className="text-sm text-muted"><T>{"Free until"}</T> {new Date(a.voucherUntil).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" })}<T>{". Nothing to cancel: it simply ends then."}</T></p>
            <Link href="/unlimited" className="btn-primary mt-3 !py-2 text-sm"><T>{"Play Unlimited"}</T></Link>
          </>
        ) : (
          <>
            <p className="mt-1 text-sm text-muted">{sub ? `Subscription ${sub.status}.` : <T>{"Not subscribed."}</T>} <T>{"Endless unranked sets for"}</T> {PLANS.monthly.price}<T>{"/month or"}</T> {PLANS.yearly.price}<T>{"/year."}</T></p>
            <Link href="/unlimited" className="btn-primary mt-3 !py-2 text-sm"><T>{"See Unlimited"}</T></Link>
          </>
        )}
        {err && <p className="mt-2 text-sm text-danger"><T>{err}</T></p>}
      </div>
    </section>
  );
}

export default function ProfilePage() {
  const { data, error, loading, reload } = useApi<ProfilePayload>("/api/profile");
  const owned = useApi<{ owned: string[]; coins: number }>("/api/store").data; // store patterns and colourways you've bought
  const tr = useT();
  const { data: account } = useAccount();
  const [name, setName] = useState("");
  const [avatar, setAvatar] = useState<Avatar>(decodeAvatar(null));
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [code, setCode] = useState("");
  const [friendMsg, setFriendMsg] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    if (data) {
      setName(data.player.name);
      setAvatar(decodeAvatar(data.player.avatar));
    }
  }, [data]);

  async function save() {
    setSaving(true);
    setMsg(null);
    try {
      await api("/api/profile", { method: "PATCH", json: { name, avatar: encodeAvatar(avatar) } });
      setMsg({ ok: true, text: "Saved. Your new kit is on the tables." });
      reload();
    } catch (e) {
      setMsg({ ok: false, text: (e as Error).message });
    } finally {
      setSaving(false);
    }
  }

  async function addFriend(e: React.FormEvent) {
    e.preventDefault();
    setFriendMsg(null);
    try {
      const f = await api<{ name: string }>("/api/friends", { method: "POST", json: { code } });
      setFriendMsg({ ok: true, text: tr("{name} added. You're now on each other's friends table.", { name: f.name }) });
      setCode("");
      reload();
    } catch (err) {
      setFriendMsg({ ok: false, text: (err as Error).message });
    }
  }

  async function removeFriend(id: string) {
    await api("/api/friends", { method: "DELETE", json: { id } }).catch(() => null);
    reload();
  }

  if (loading && !data) return <div className="card h-72 animate-pulse" />;
  if (error) return <p className="text-danger">{error.message} <button className="underline" onClick={reload}><T>{"Retry"}</T></button></p>;
  if (!data) return null;
  const s = data.stats;
  const totalAnswers = Object.values(s.rarityCounts).reduce((a, b) => a + b, 0);
  const dirty = name !== data.player.name || encodeAvatar(avatar) !== data.player.avatar;
  const maxHist = Math.max(...data.history.map((h) => h.score), 1);

  return (
    <div className="space-y-6">
      <AccountPanel />
      <section className="card p-6">
        <div className="flex flex-col gap-6 sm:flex-row sm:items-center">
          <div className="grid size-28 shrink-0 place-items-center rounded-3xl border border-line bg-black/30">
            <PlayerAvatar avatar={encodeAvatar(avatar)} look={data.player.look} size={88} />
          </div>
          <div className="flex-1 space-y-3">
            <label className="block">
              <span className="flex flex-wrap items-center gap-2"><span className="pixel text-[9px] uppercase text-cyan"><T>{"Player name"}</T></span><TrophyBadges holds={data.holds} />{data.player.vip && <VipBadge />}</span>
              <input className="input-pitch mt-1 !py-2.5 !text-lg" value={name} maxLength={20} onChange={(e) => setName(e.target.value)} />
            </label>
            <p className="text-sm text-muted"><T>{"Friend code:"}</T> <span className="scoreboard rounded-md bg-white/5 px-2 py-0.5 text-chalk">{data.player.friendCode}</span> <span className="text-dim"><T>{"· share it so friends can add you"}</T></span></p>
          </div>
        </div>

        <div className="mt-6 grid gap-5 sm:grid-cols-3">
          <div>
            <p className="text-xs font-bold uppercase tracking-[.18em] text-muted"><T>{"Kit colours"}</T></p>
            <div className="mt-2 flex flex-wrap gap-2">
              {KIT_COLORS.map(([p, s2], i) => {
                const locked = i >= FREE_COLORS && !owned?.owned.includes(`color:${i}`);
                return locked ? (
                  <Link key={i} href="/store" title={tr("In the store")} aria-label={tr("Kit colour {n}, in the store", { n: i + 1 })}
                    className="relative size-8 rounded-full border-2 border-transparent opacity-50"
                    style={{ background: `linear-gradient(135deg, ${p} 50%, ${s2} 50%)` }}><span className="absolute -right-1 -top-1 text-chalk"><PixelIcon name="lock" size={10} /></span></Link>
                ) : (
                  <button key={i} aria-label={tr("Kit colour {n}", { n: i + 1 })} onClick={() => setAvatar({ ...avatar, color: i })}
                    className={`size-8 rounded-full border-2 ${avatar.color === i ? "border-pitch" : "border-transparent"}`}
                    style={{ background: `linear-gradient(135deg, ${p} 50%, ${s2} 50%)` }} />
                );
              })}
            </div>
          </div>
          <div>
            <p className="text-xs font-bold uppercase tracking-[.18em] text-muted"><T>{"Pattern"}</T></p>
            <div className="mt-2 flex flex-wrap gap-2">
              {PATTERNS.map((p, i) => i >= FREE_PATTERNS && !owned?.owned.includes(`pattern:${p}`) ? (
                <Link key={p} href="/store" title={tr("In the store")} className="rounded-full border border-line px-3 py-1 text-sm capitalize text-dim"><PixelIcon name="lock" size={10} /> <T>{p.charAt(0).toUpperCase() + p.slice(1)}</T></Link>
              ) : (
                <button key={p} onClick={() => setAvatar({ ...avatar, pattern: p })}
                  className={`rounded-full border px-3 py-1 text-sm capitalize ${avatar.pattern === p ? "border-pitch text-pitch" : "border-line-strong text-muted"}`}><T>{p.charAt(0).toUpperCase() + p.slice(1)}</T></button>
              ))}
            </div>
          </div>
          <label className="block">
            <span className="block text-xs font-bold uppercase tracking-[.18em] text-muted"><T>{"Squad number"}</T></span>
            <input type="number" min={1} max={99} className="input-pitch mt-2 !w-24 !py-2 !text-lg" value={avatar.number}
              onChange={(e) => setAvatar({ ...avatar, number: Math.min(99, Math.max(1, Number(e.target.value) || 1)) })} />
          </label>
        </div>
        <div className="mt-6 flex items-center gap-4">
          <button className="btn-primary" onClick={save} disabled={!dirty || saving}>{saving ? <T>{"Saving…"}</T> : <T>{"Save profile"}</T>}</button>
          <Link href="/store" className="btn-ghost"><T>{"Store"}</T>{owned ? ` · ${tr("{n} coins", { n: owned.coins.toLocaleString("en-US") })}` : ""}</Link>
          {msg && <p className={`text-sm ${msg.ok ? "text-pitch" : "text-danger"}`}><T>{msg.text}</T></p>}
        </div>
      </section>

      <section className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        <Tile label="Games" value={s.gamesPlayed} />
        <Tile label="Current streak" value={<>{s.currentStreak}<span style={{ color: "#ff9f1c" }}><PixelIcon name="flame" size={12} /></span></>} />
        <Tile label="Longest streak" value={s.longestStreak} />
        <Tile label="Best score" value={s.bestScore ?? "—"} sub={s.bestDate ?? undefined} />
        <Tile label="Average" value={s.averageScore ?? "—"} sub={tr("of {n}", { n: MAX_SCORE })} />
        <Tile label="Correct rate" value={s.correctRate === null ? "—" : `${Math.round(s.correctRate * 100)}%`} />
      </section>

      <TrophyCabinet trophies={data.trophies} />

      <section className="grid gap-6 md:grid-cols-2">
        <div className="card p-5">
          <p className="text-xs font-bold uppercase tracking-[.2em] text-muted"><T>{"Rarity cabinet"}</T></p>
          <ul className="mt-3 space-y-2">
            {[...RARITY_TIERS].reverse().map((t) => (
              <li key={t.id} className="grid grid-cols-[8rem_1fr_2.5rem] items-center gap-3 text-sm">
                <span style={{ color: t.color }} className="font-semibold"><T>{t.label}</T></span>
                <span className="h-2 rounded-full bg-white/5"><span className="block h-2 rounded-full" style={{ width: `${totalAnswers ? (s.rarityCounts[t.id] / totalAnswers) * 100 : 0}%`, background: t.color }} /></span>
                <span className="scoreboard text-right">{s.rarityCounts[t.id]}</span>
              </li>
            ))}
            <li className="grid grid-cols-[8rem_1fr_2.5rem] items-center gap-3 text-sm">
              <span className="font-semibold text-danger"><T>{"Misses"}</T></span>
              <span className="h-2 rounded-full bg-white/5"><span className="block h-2 rounded-full bg-danger" style={{ width: `${totalAnswers ? (s.rarityCounts.wrong / totalAnswers) * 100 : 0}%` }} /></span>
              <span className="scoreboard text-right">{s.rarityCounts.wrong}</span>
            </li>
          </ul>
        </div>

        <div className="card p-5">
          <p className="text-xs font-bold uppercase tracking-[.2em] text-muted"><T>{"Form guide"}</T></p>
          {data.history.length === 0 ? (
            <div className="mt-4">
              <p className="text-muted"><T>{"No completed matchdays yet."}</T></p>
              <Link href="/play" className="btn-primary mt-4"><T>{"Play today"}</T></Link>
            </div>
          ) : (
            <ul className="mt-3 max-h-72 space-y-1 overflow-auto pr-1">
              {data.history.map((h) => (
                <li key={h.date}>
                  <Link href={`/results?date=${h.date}`} className="grid grid-cols-[4.5rem_1fr_3rem] items-center gap-3 rounded-lg px-2 py-1.5 text-sm hover:bg-white/5">
                    <span className="scoreboard text-muted">#{h.number}</span>
                    <span className="h-2 rounded-full bg-white/5"><span className="block h-2 rounded-full bg-pitch" style={{ width: `${(h.score / maxHist) * 100}%` }} /></span>
                    <span className="scoreboard text-right font-bold">{h.score}</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>

      {data.unlimited && (
        <section className="card p-5">
          <p className="text-xs font-bold uppercase tracking-[.2em] text-gold"><T>{"Unlimited · unranked practice"}</T></p>
          <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
            <Tile label="Sets" value={data.unlimited.sets} />
            <Tile label="Best set" value={data.unlimited.bestSet} sub={`of ${MAX_SCORE}`} />
            <Tile label="Answers" value={data.unlimited.answered} />
            <Tile label="Correct" value={data.unlimited.answered ? `${Math.round((data.unlimited.correct / data.unlimited.answered) * 100)}%` : "—"} />
          </div>
          <p className="mt-2 text-xs text-dim"><T>{"Kept separate from your daily stats and never counted on leaderboards."}</T></p>
        </section>
      )}

      <section id="friends" className="card scroll-mt-24 p-5">
        <p className="text-xs font-bold uppercase tracking-[.2em] text-muted"><T>{"Friends"}</T></p>
        <FriendRequestsList requests={data.friendRequests} onChange={reload} />
        <FriendSearch onChange={reload} />
        <p className="mt-4 text-xs uppercase tracking-[.16em] text-dim"><T>{"Or add instantly with a friend code"}</T></p>
        <form onSubmit={addFriend} className="mt-2 flex flex-wrap gap-2">
          <input className="input-pitch !w-48 !py-2 !text-base uppercase" placeholder={tr("Friend code")} value={code} maxLength={6}
            onChange={(e) => setCode(e.target.value.toUpperCase())} aria-label={tr("Friend code")} />
          <button className="btn-primary !py-2" disabled={code.length < 6}><T>{"Add friend"}</T></button>
        </form>
        {friendMsg && <p className={`mt-2 text-sm ${friendMsg.ok ? "text-pitch" : "text-danger"}`}><T>{friendMsg.text}</T></p>}
        <ul className="mt-4 divide-y divide-line">
          {data.friends.length === 0 && <li className="py-2 text-sm text-muted"><T>{"No friends yet. Find them by name or swap codes, then compete on the Friends table."}</T></li>}
          {data.friends.map((f) => (
            <li key={f.id} className="flex items-center gap-3 py-2">
              <KitAvatar avatar={f.avatar} size={30} />
              <span className="flex min-w-0 flex-1 items-center gap-1.5"><span className="truncate font-semibold">{f.name}</span>{f.vip && <VipBadge />}</span>
              <button className="text-xs text-muted hover:text-danger" onClick={() => removeFriend(f.id)}><T>{"Remove"}</T></button>
            </li>
          ))}
        </ul>
      </section>
      <Reminders />
      <DeleteAccount signedIn={!!account?.signedIn} />
      <p className="text-xs text-dim"><T>{"Guests are remembered by this browser; signed-in players by their account."}</T></p>
    </div>
  );
}

/** Danger zone: permanently delete this player (also required by the app stores). */
function DeleteAccount({ signedIn }: { signedIn: boolean }) {
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function remove(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setErr(null);
    try {
      await api("/api/profile", { method: "DELETE", json: { confirm: typed.trim().toUpperCase() } });
      if (signedIn) await signOut({ redirectTo: "/" });
      else window.location.href = "/";
    } catch (e2) {
      setErr((e2 as Error).message);
      setBusy(false);
    }
  }

  return (
    <section className="card border-danger/40 p-5">
      <p className="text-xs font-bold uppercase tracking-[.2em] text-danger"><T>{"Delete account"}</T></p>
      {!open ? (
        <div className="mt-2 flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-muted"><T>{"Permanently delete your player, stats, streaks and friends"}</T>{signedIn ? <T>{", and unlink your Google account"}</T> : ""}.</p>
          <button className="btn-ghost !py-2 text-sm !text-danger" onClick={() => setOpen(true)}><T>{"Delete account…"}</T></button>
        </div>
      ) : (
        <form onSubmit={remove} className="mt-2 space-y-3">
          <p className="text-sm text-muted">
            <T>{"This can't be undone. Your name disappears from every leaderboard and your stats are gone for good. Your past answers stay only as anonymous answers, so other players' scores don't change. If you have Unlimited, cancel it first in Manage billing. Type"}</T> <b className="text-chalk"><T>{"DELETE"}</T></b> <T>{"to confirm."}</T>
          </p>
          <div className="flex flex-wrap gap-2">
            <input className="input-pitch !w-40 !py-2 !text-base uppercase" value={typed} onChange={(e) => { setTyped(e.target.value); setErr(null); }}
              placeholder="DELETE" aria-label="Type DELETE to confirm" autoComplete="off" />
            <button className="btn-primary !py-2 !bg-danger" disabled={busy || typed.trim().toUpperCase() !== "DELETE"}>
              {busy ? <T>{"Deleting…"}</T> : <T>{"Delete forever"}</T>}
            </button>
            <button type="button" className="btn-ghost !py-2" onClick={() => { setOpen(false); setTyped(""); setErr(null); }}><T>{"Keep my account"}</T></button>
          </div>
          {err && <p className="text-sm text-danger"><T>{err}</T></p>}
        </form>
      )}
    </section>
  );
}

/** Player of the Week / Month / Year awards won, with counts. */
function TrophyCabinet({ trophies }: { trophies: ProfilePayload["trophies"] }) {
  const { locale } = useLang();
  const tr = useT();
  const count = (k: "week" | "month" | "year") => trophies.filter((t) => t.kind === k).length;
  const label = (t: ProfilePayload["trophies"][number]) =>
    t.kind === "year" ? t.key
    : t.kind === "month" ? new Date(`${t.from}T00:00:00Z`).toLocaleDateString(locale, { month: "long", year: "numeric", timeZone: "UTC" })
    : tr("Week of {date}", { date: new Date(`${t.from}T00:00:00Z`).toLocaleDateString(locale, { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }) });
  return (
    <section className="card p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs font-bold uppercase tracking-[.2em] text-muted"><T>{"Trophy cabinet"}</T></p>
        <Link href="/nominees" className="text-sm text-cyan underline"><T>{"Nominees →"}</T></Link>
      </div>
      <div className="mt-3 grid grid-cols-3 gap-3">
        {(["week", "month", "year"] as const).map((k) => (
          <div key={k} className="border-4 border-edge bg-[#0b0822] p-3 text-center">
            <TrophyBadge kind={k} />
            <p className="scoreboard mt-2 text-3xl leading-none text-gold">{count(k)}</p>
            <p className="mt-1 text-[11px] text-dim"><T>{AWARD_NAMES[k]}</T></p>
          </div>
        ))}
      </div>
      {trophies.length > 0 ? (
        <ul className="mt-4 space-y-1.5 text-sm text-muted">
          {trophies.slice(0, 12).map((t) => (
            <li key={`${t.kind}:${t.key}`} className="flex items-center gap-2"><TrophyBadge kind={t.kind} /> {label(t)} <span className="scoreboard text-dim">· {t.points} <T>{"pts"}</T></span></li>
          ))}
        </ul>
      ) : <p className="mt-3 text-sm text-dim"><T>{"No trophies yet. Top the Nominees table when a week, month or year ends to win one."}</T></p>}
    </section>
  );
}
