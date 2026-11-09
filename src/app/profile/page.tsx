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

function Tile({ label, value, sub }: { label: string; value: React.ReactNode; sub?: string }) {
  return (
    <div className="card p-4">
      <p className="text-[.7rem] font-bold uppercase tracking-[.18em] text-muted">{label}</p>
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
          <p className="pixel text-xs uppercase leading-relaxed text-gold">Playing as a guest</p>
          <p className="text-sm text-muted">Sign in with Google to keep your streak on every device and unlock Unlimited. Today's progress comes with you.</p>
        </div>
        <Link href="/login?callbackUrl=/profile" className="btn-primary">Sign in</Link>
      </section>
    );
  }
  const sub = a.subscription;
  const renews = sub?.renewsAt ? new Date(sub.renewsAt).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" }) : null;
  return (
    <section className="card grid gap-5 p-5 sm:grid-cols-2">
      <div>
        <p className="text-xs font-bold uppercase tracking-[.18em] text-muted">Account</p>
        <p className="mt-1 font-semibold">{a.name ?? a.email}</p>
        <p className="text-sm text-muted">{a.email && a.name ? `${a.email} · ` : ""}via {PROVIDER_LABEL[a.provider ?? ""] ?? a.provider}</p>
        <button className="mt-3 text-sm font-semibold text-muted underline hover:text-chalk" onClick={() => signOut({ redirectTo: "/" })}>Sign out</button>
      </div>
      <div>
        <p className="text-xs font-bold uppercase tracking-[.18em] text-muted">RABONA Unlimited</p>
        {sub?.paymentFailed && (
          <div className="mt-2 rounded-xl border border-danger/40 bg-danger/10 px-3 py-2 text-sm text-danger">
            Your last renewal payment failed. Update your card to keep Unlimited.
            <button className="ml-1 font-semibold underline" onClick={manage} disabled={busy}>Update payment method</button>
          </div>
        )}
        {a.lifetime ? (
          <>
            <p className="mt-1 font-semibold text-gold">Founder&apos;s Pass · lifetime</p>
            <p className="text-sm text-muted">Unlimited for life. Thanks for being one of the first {FOUNDER.limit}!</p>
            {sub?.active && !sub.cancelAtPeriodEnd && !sub.test && (
              <p className="mt-2 rounded-xl border border-gold/40 bg-gold/10 px-3 py-2 text-sm text-gold">
                You still have a {sub.plan} subscription. <button className="font-semibold underline" onClick={manage} disabled={busy}>Cancel it in Manage billing</button> so you aren&apos;t charged again.
              </p>
            )}
            <Link href="/unlimited" className="btn-primary mt-3 !py-2 text-sm">Play Unlimited</Link>
          </>
        ) : sub?.active ? (
          <>
            <p className="mt-1 font-semibold text-gold">Active{sub.test ? " (test, no charge)" : ""}</p>
            <p className="text-sm text-muted">{sub.cancelAtPeriodEnd ? `Ends ${renews}` : `Renews ${renews}`} · {PLANS[sub.plan].price}/{PLANS[sub.plan].per}</p>
            <div className="mt-3 flex flex-wrap gap-2">
              <Link href="/unlimited" className="btn-primary !py-2 text-sm">Play Unlimited</Link>
              <button className="btn-ghost !py-2 text-sm" onClick={manage} disabled={busy}>{sub.test ? "Cancel test subscription" : "Manage billing"}</button>
            </div>
            {a.billing.founder.enabled && a.billing.founder.left > 0 && (
              <p className="mt-3 text-sm text-muted">
                <Link href="/unlimited?founder=1" className="font-semibold text-gold underline">Switch to the Founder&apos;s Pass</Link>: {FOUNDER.price} once for lifetime Unlimited, only {a.billing.founder.left} of {FOUNDER.limit} left.
              </p>
            )}
          </>
        ) : a.voucherUntil ? (
          <>
            <p className="mt-1 font-semibold text-gold">Active (voucher)</p>
            <p className="text-sm text-muted">Free until {new Date(a.voucherUntil).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" })}. Nothing to cancel: it simply ends then.</p>
            <Link href="/unlimited" className="btn-primary mt-3 !py-2 text-sm">Play Unlimited</Link>
          </>
        ) : (
          <>
            <p className="mt-1 text-sm text-muted">{sub ? `Subscription ${sub.status}.` : "Not subscribed."} Endless unranked sets for {PLANS.monthly.price}/month or {PLANS.yearly.price}/year.</p>
            <Link href="/unlimited" className="btn-primary mt-3 !py-2 text-sm">See Unlimited</Link>
          </>
        )}
        {err && <p className="mt-2 text-sm text-danger">{err}</p>}
      </div>
    </section>
  );
}

export default function ProfilePage() {
  const { data, error, loading, reload } = useApi<ProfilePayload>("/api/profile");
  const owned = useApi<{ owned: string[]; coins: number }>("/api/store").data; // store patterns and colourways you've bought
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
      setFriendMsg({ ok: true, text: `${f.name} added. You're now on each other's friends table.` });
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
  if (error) return <p className="text-danger">{error.message} <button className="underline" onClick={reload}>Retry</button></p>;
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
              <span className="flex flex-wrap items-center gap-2"><span className="pixel text-[9px] uppercase text-cyan">Player name</span><TrophyBadges holds={data.holds} />{data.player.vip && <VipBadge />}</span>
              <input className="input-pitch mt-1 !py-2.5 !text-lg" value={name} maxLength={20} onChange={(e) => setName(e.target.value)} />
            </label>
            <p className="text-sm text-muted">Friend code: <span className="scoreboard rounded-md bg-white/5 px-2 py-0.5 text-chalk">{data.player.friendCode}</span> <span className="text-dim">· share it so friends can add you</span></p>
          </div>
        </div>

        <div className="mt-6 grid gap-5 sm:grid-cols-3">
          <div>
            <p className="text-xs font-bold uppercase tracking-[.18em] text-muted">Kit colours</p>
            <div className="mt-2 flex flex-wrap gap-2">
              {KIT_COLORS.map(([p, s2], i) => {
                const locked = i >= FREE_COLORS && !owned?.owned.includes(`color:${i}`);
                return locked ? (
                  <Link key={i} href="/store" title="In the store" aria-label={`Kit colour ${i + 1}, in the store`}
                    className="relative size-8 rounded-full border-2 border-transparent opacity-50"
                    style={{ background: `linear-gradient(135deg, ${p} 50%, ${s2} 50%)` }}><span className="absolute -right-1 -top-1 text-[10px]">🔒</span></Link>
                ) : (
                  <button key={i} aria-label={`Kit colour ${i + 1}`} onClick={() => setAvatar({ ...avatar, color: i })}
                    className={`size-8 rounded-full border-2 ${avatar.color === i ? "border-pitch" : "border-transparent"}`}
                    style={{ background: `linear-gradient(135deg, ${p} 50%, ${s2} 50%)` }} />
                );
              })}
            </div>
          </div>
          <div>
            <p className="text-xs font-bold uppercase tracking-[.18em] text-muted">Pattern</p>
            <div className="mt-2 flex flex-wrap gap-2">
              {PATTERNS.map((p, i) => i >= FREE_PATTERNS && !owned?.owned.includes(`pattern:${p}`) ? (
                <Link key={p} href="/store" title="In the store" className="rounded-full border border-line px-3 py-1 text-sm capitalize text-dim">🔒 {p}</Link>
              ) : (
                <button key={p} onClick={() => setAvatar({ ...avatar, pattern: p })}
                  className={`rounded-full border px-3 py-1 text-sm capitalize ${avatar.pattern === p ? "border-pitch text-pitch" : "border-line-strong text-muted"}`}>{p}</button>
              ))}
            </div>
          </div>
          <label className="block">
            <span className="block text-xs font-bold uppercase tracking-[.18em] text-muted">Squad number</span>
            <input type="number" min={1} max={99} className="input-pitch mt-2 !w-24 !py-2 !text-lg" value={avatar.number}
              onChange={(e) => setAvatar({ ...avatar, number: Math.min(99, Math.max(1, Number(e.target.value) || 1)) })} />
          </label>
        </div>
        <div className="mt-6 flex items-center gap-4">
          <button className="btn-primary" onClick={save} disabled={!dirty || saving}>{saving ? "Saving…" : "Save profile"}</button>
          <Link href="/store" className="btn-ghost">🛍️ Store{owned ? ` · ${owned.coins.toLocaleString("en-US")} coins` : ""}</Link>
          {msg && <p className={`text-sm ${msg.ok ? "text-pitch" : "text-danger"}`}>{msg.text}</p>}
        </div>
      </section>

      <section className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        <Tile label="Games" value={s.gamesPlayed} />
        <Tile label="Current streak" value={`${s.currentStreak}🔥`} />
        <Tile label="Longest streak" value={s.longestStreak} />
        <Tile label="Best score" value={s.bestScore ?? "—"} sub={s.bestDate ?? undefined} />
        <Tile label="Average" value={s.averageScore ?? "—"} sub={`of ${MAX_SCORE}`} />
        <Tile label="Correct rate" value={s.correctRate === null ? "—" : `${Math.round(s.correctRate * 100)}%`} />
      </section>

      <TrophyCabinet trophies={data.trophies} />

      <section className="grid gap-6 md:grid-cols-2">
        <div className="card p-5">
          <p className="text-xs font-bold uppercase tracking-[.2em] text-muted">Rarity cabinet</p>
          <ul className="mt-3 space-y-2">
            {[...RARITY_TIERS].reverse().map((t) => (
              <li key={t.id} className="grid grid-cols-[8rem_1fr_2.5rem] items-center gap-3 text-sm">
                <span style={{ color: t.color }} className="font-semibold">{t.label}</span>
                <span className="h-2 rounded-full bg-white/5"><span className="block h-2 rounded-full" style={{ width: `${totalAnswers ? (s.rarityCounts[t.id] / totalAnswers) * 100 : 0}%`, background: t.color }} /></span>
                <span className="scoreboard text-right">{s.rarityCounts[t.id]}</span>
              </li>
            ))}
            <li className="grid grid-cols-[8rem_1fr_2.5rem] items-center gap-3 text-sm">
              <span className="font-semibold text-danger">Misses</span>
              <span className="h-2 rounded-full bg-white/5"><span className="block h-2 rounded-full bg-danger" style={{ width: `${totalAnswers ? (s.rarityCounts.wrong / totalAnswers) * 100 : 0}%` }} /></span>
              <span className="scoreboard text-right">{s.rarityCounts.wrong}</span>
            </li>
          </ul>
        </div>

        <div className="card p-5">
          <p className="text-xs font-bold uppercase tracking-[.2em] text-muted">Form guide</p>
          {data.history.length === 0 ? (
            <div className="mt-4">
              <p className="text-muted">No completed matchdays yet.</p>
              <Link href="/play" className="btn-primary mt-4">Play today</Link>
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
          <p className="text-xs font-bold uppercase tracking-[.2em] text-gold">Unlimited · unranked practice</p>
          <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
            <Tile label="Sets" value={data.unlimited.sets} />
            <Tile label="Best set" value={data.unlimited.bestSet} sub={`of ${MAX_SCORE}`} />
            <Tile label="Answers" value={data.unlimited.answered} />
            <Tile label="Correct" value={data.unlimited.answered ? `${Math.round((data.unlimited.correct / data.unlimited.answered) * 100)}%` : "—"} />
          </div>
          <p className="mt-2 text-xs text-dim">Kept separate from your daily stats and never counted on leaderboards.</p>
        </section>
      )}

      <section id="friends" className="card scroll-mt-24 p-5">
        <p className="text-xs font-bold uppercase tracking-[.2em] text-muted">Friends</p>
        <FriendRequestsList requests={data.friendRequests} onChange={reload} />
        <FriendSearch onChange={reload} />
        <p className="mt-4 text-xs uppercase tracking-[.16em] text-dim">Or add instantly with a friend code</p>
        <form onSubmit={addFriend} className="mt-2 flex flex-wrap gap-2">
          <input className="input-pitch !w-48 !py-2 !text-base uppercase" placeholder="Friend code" value={code} maxLength={6}
            onChange={(e) => setCode(e.target.value.toUpperCase())} aria-label="Friend code" />
          <button className="btn-primary !py-2" disabled={code.length < 6}>Add friend</button>
        </form>
        {friendMsg && <p className={`mt-2 text-sm ${friendMsg.ok ? "text-pitch" : "text-danger"}`}>{friendMsg.text}</p>}
        <ul className="mt-4 divide-y divide-line">
          {data.friends.length === 0 && <li className="py-2 text-sm text-muted">No friends yet. Find them by name or swap codes, then compete on the Friends table.</li>}
          {data.friends.map((f) => (
            <li key={f.id} className="flex items-center gap-3 py-2">
              <KitAvatar avatar={f.avatar} size={30} />
              <span className="flex min-w-0 flex-1 items-center gap-1.5"><span className="truncate font-semibold">{f.name}</span>{f.vip && <VipBadge />}</span>
              <button className="text-xs text-muted hover:text-danger" onClick={() => removeFriend(f.id)}>Remove</button>
            </li>
          ))}
        </ul>
      </section>
      <Reminders />
      <DeleteAccount signedIn={!!account?.signedIn} />
      <p className="text-xs text-dim">Guests are remembered by this browser; signed-in players by their account.</p>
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
      <p className="text-xs font-bold uppercase tracking-[.2em] text-danger">Delete account</p>
      {!open ? (
        <div className="mt-2 flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-muted">Permanently delete your player, stats, streaks and friends{signedIn ? ", and unlink your Google account" : ""}.</p>
          <button className="btn-ghost !py-2 text-sm !text-danger" onClick={() => setOpen(true)}>Delete account…</button>
        </div>
      ) : (
        <form onSubmit={remove} className="mt-2 space-y-3">
          <p className="text-sm text-muted">
            This can&apos;t be undone. Your name disappears from every leaderboard and your stats are gone for good. Your past answers
            stay only as anonymous answers, so other players&apos; scores don&apos;t change. If you have Unlimited, cancel it first in
            Manage billing. Type <b className="text-chalk">DELETE</b> to confirm.
          </p>
          <div className="flex flex-wrap gap-2">
            <input className="input-pitch !w-40 !py-2 !text-base uppercase" value={typed} onChange={(e) => { setTyped(e.target.value); setErr(null); }}
              placeholder="DELETE" aria-label="Type DELETE to confirm" autoComplete="off" />
            <button className="btn-primary !py-2 !bg-danger" disabled={busy || typed.trim().toUpperCase() !== "DELETE"}>
              {busy ? "Deleting…" : "Delete forever"}
            </button>
            <button type="button" className="btn-ghost !py-2" onClick={() => { setOpen(false); setTyped(""); setErr(null); }}>Keep my account</button>
          </div>
          {err && <p className="text-sm text-danger">{err}</p>}
        </form>
      )}
    </section>
  );
}

/** Player of the Week / Month / Year awards won, with counts. */
function TrophyCabinet({ trophies }: { trophies: ProfilePayload["trophies"] }) {
  const count = (k: "week" | "month" | "year") => trophies.filter((t) => t.kind === k).length;
  const label = (t: ProfilePayload["trophies"][number]) =>
    t.kind === "year" ? t.key
    : t.kind === "month" ? new Date(`${t.from}T00:00:00Z`).toLocaleDateString("en-GB", { month: "long", year: "numeric", timeZone: "UTC" })
    : `Week of ${new Date(`${t.from}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" })}`;
  return (
    <section className="card p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs font-bold uppercase tracking-[.2em] text-muted">Trophy cabinet</p>
        <Link href="/nominees" className="text-sm text-cyan underline">Nominees →</Link>
      </div>
      <div className="mt-3 grid grid-cols-3 gap-3">
        {(["week", "month", "year"] as const).map((k) => (
          <div key={k} className="border-4 border-edge bg-[#0b0822] p-3 text-center">
            <TrophyBadge kind={k} />
            <p className="scoreboard mt-2 text-3xl leading-none text-gold">{count(k)}</p>
            <p className="mt-1 text-[11px] text-dim">{AWARD_NAMES[k]}</p>
          </div>
        ))}
      </div>
      {trophies.length > 0 ? (
        <ul className="mt-4 space-y-1.5 text-sm text-muted">
          {trophies.slice(0, 12).map((t) => (
            <li key={`${t.kind}:${t.key}`} className="flex items-center gap-2"><TrophyBadge kind={t.kind} /> {label(t)} <span className="scoreboard text-dim">· {t.points} pts</span></li>
          ))}
        </ul>
      ) : <p className="mt-3 text-sm text-dim">No trophies yet. Top the Nominees table when a week, month or year ends to win one.</p>}
    </section>
  );
}
