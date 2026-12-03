"use client";
import Link from "next/link";
import { useState } from "react";
import { api, useApi } from "@/lib/api";
import { PACK, TIER_LABEL, tierOf, type Card, type PackView, type Tier } from "@/lib/pack";
import { T } from "@/components/T";
import { useT } from "@/components/I18n";

/**
 * The pack giveaway, linked from the Instagram reel: sign in, open one pack of three player cards (once per
 * account), screenshot it and comment it on the reel. The best pack wins 3 months of Unlimited (src/server/pack.ts).
 */

const LOOK: Record<Tier, { bg: string; edge: string; fg: string; glow: string }> = {
  icon: { bg: "linear-gradient(160deg,#ff5fa2,#c77dff 55%,#3ee6ff)", edge: "#fff6e3", fg: "#07051a", glow: "0 0 28px #ff5fa2" },
  gold: { bg: "linear-gradient(160deg,#ffe27a,#ffd23f 50%,#c99a1a)", edge: "#7a5a10", fg: "#07051a", glow: "0 0 18px #ffd23f88" },
  silver: { bg: "linear-gradient(160deg,#f2f2f8,#c9c4e8 55%,#8a86a8)", edge: "#4a4766", fg: "#07051a", glow: "none" },
  bronze: { bg: "linear-gradient(160deg,#e8a878,#c07a4a 55%,#7a4a2a)", edge: "#4a2a14", fg: "#07051a", glow: "none" },
};
const IG_URL = "https://www.instagram.com/playrabona.app/";

function PlayerCard({ card, delay, flip }: { card: Card; delay: number; flip: boolean }) {
  const tier = tierOf(card.r), look = LOOK[tier];
  return (
    <div className="pack-card" style={{ animationDelay: `${delay}s` }} data-flip={flip ? "1" : undefined}>
      <div className="pack-face pack-back" aria-hidden><span className="pixel text-[10px] text-gold">RABONA</span></div>
      <div className="pack-face pack-front" style={{ background: look.bg, borderColor: look.edge, boxShadow: `6px 6px 0 var(--edge), ${look.glow}`, color: look.fg }}>
        <span className="pixel text-3xl leading-none">{card.r}</span>
        <span className="pixel mt-1 text-[9px] uppercase opacity-80"><T>{TIER_LABEL[tier]}</T></span>
        <span className="mt-auto text-center text-sm font-bold leading-tight">{card.n}</span>
      </div>
    </div>
  );
}

export default function PackPage() {
  const t = useT();
  const state = useApi<PackView>("/api/pack");
  const [ig, setIg] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [fresh, setFresh] = useState<PackView["pack"]>(null); // just opened: flip the cards one by one
  const data = state.data;
  const pack = fresh ?? data?.pack ?? null;

  async function open() {
    setBusy(true); setErr(null);
    try { const r = await api<PackView>("/api/pack", { method: "POST", json: { ig } }); setFresh(r.pack); }
    catch (e) { setErr((e as Error).message); }
    finally { setBusy(false); }
  }

  return (
    <div className="mx-auto max-w-md space-y-5">
      <style>{`
        .pack-card { position: relative; aspect-ratio: 5 / 7; perspective: 600px; }
        .pack-face { position: absolute; inset: 0; display: flex; flex-direction: column; align-items: center; padding: 10px 6px; border: 4px solid var(--edge); backface-visibility: hidden; transition: transform .6s; }
        .pack-back { justify-content: center; background: repeating-linear-gradient(45deg,#16123a 0 8px,#1e1850 8px 16px); box-shadow: 6px 6px 0 var(--edge); transform: rotateY(180deg); }
        .pack-card[data-flip] .pack-back { animation: pack-back .6s both; animation-delay: inherit; }
        .pack-card[data-flip] .pack-front { animation: pack-front .6s both; animation-delay: inherit; }
        @keyframes pack-back { from { transform: rotateY(0); } to { transform: rotateY(180deg); } }
        @keyframes pack-front { from { transform: rotateY(-180deg); } to { transform: rotateY(0); } }
        @keyframes pack-wobble { 0%,100% { transform: rotate(-2deg); } 50% { transform: rotate(2deg) translateY(-4px); } }
        .pack-wobble { animation: pack-wobble 1.6s ease-in-out infinite; }
        @media (prefers-reduced-motion: reduce) { .pack-card[data-flip] .pack-back, .pack-card[data-flip] .pack-front, .pack-wobble { animation: none; } }
      `}</style>

      <div className="text-center">
        <p className="pixel text-[10px] uppercase text-pink"><T>{"Pack giveaway"}</T></p>
        <h1 className="pixel mt-2 text-xl uppercase leading-snug"><T>{"Open your pack"}</T></h1>
        <p className="mt-2 text-muted"><T vars={{ prize: t(PACK.prize) }}>{"Three players, one try. The best pack wins {prize}."}</T></p>
      </div>

      {state.loading && !data ? <div className="card h-64 animate-pulse" /> : state.error && !data ? (
        <div className="card p-5 text-center"><p className="text-danger">{state.error.message}</p><button className="btn-ghost mt-3" onClick={() => state.reload()}><T>{"Retry"}</T></button></div>
      ) : pack ? (
        <div className="card space-y-4 p-5">
          <div className="grid grid-cols-3 gap-3">
            {pack.cards.map((c, i) => <PlayerCard key={c.n} card={c} delay={fresh ? .5 + i * .9 : 0} flip={!!fresh} />)}
          </div>
          <div className="text-center">
            <p className="text-sm uppercase text-dim"><T>{"Pack total"}</T></p>
            <p className="pixel text-4xl text-gold">{pack.total}</p>
            <p className="mt-2 pixel text-[11px] text-cyan">{pack.code}</p>
            {pack.ig && <p className="mt-1 text-xs text-dim">@{pack.ig}</p>}
          </div>
          <p className="text-center text-sm"><T>{"Screenshot this and comment it on our reel. The code proves it's your real pack."}</T></p>
          <a href={IG_URL} target="_blank" rel="noopener noreferrer" className="btn-ghost block text-center"><T>{"Comment on Instagram"}</T></a>
          <Link href="/play" className="btn-primary block text-center"><T>{"Now play today's quiz"}</T></Link>
        </div>
      ) : !data?.open ? (
        <div className="card p-5 text-center"><p className="pixel text-sm uppercase text-danger"><T>{"This pack giveaway has closed."}</T></p></div>
      ) : (
        <div className="card space-y-4 p-5 text-center">
          <div className="pack-wobble mx-auto grid h-48 w-36 place-items-center border-4 border-edge" style={{ background: "linear-gradient(160deg,#ff5fa2,#c77dff 50%,#22306e)", boxShadow: "8px 8px 0 var(--edge)" }}>
            <div><p className="pixel text-[10px] text-chalk">RABONA</p><p className="pixel mt-2 text-3xl text-gold">?</p><p className="pixel mt-2 text-[9px] text-chalk">3 <T>{"players"}</T></p></div>
          </div>
          {data.signedIn ? (
            <>
              <label className="block text-start text-sm">
                <span className="text-muted"><T>{"Your Instagram username (optional, helps us find you if you win)"}</T></span>
                <input value={ig} onChange={(e) => setIg(e.target.value)} placeholder="@username" maxLength={31} autoCapitalize="none" autoCorrect="off" spellCheck={false} className="input-pitch mt-1 w-full !py-2 !text-base" />
              </label>
              <button className="btn-primary w-full" onClick={open} disabled={busy}>{busy ? "…" : <T>{"Open my pack"}</T>}</button>
              <p className="text-xs text-dim"><T>{"You can only open one pack. No second tries."}</T></p>
            </>
          ) : (
            <>
              <p><T>{"Sign in to open your pack. One pack per account."}</T></p>
              <Link href={`/login?callbackUrl=${encodeURIComponent("/pack")}`} className="btn-primary block"><T>{"Sign in to open your pack"}</T></Link>
            </>
          )}
          {err && <p className="text-danger">{err}</p>}
        </div>
      )}

      {data?.odds && (
        <div className="card space-y-3 p-5 text-sm">
          <p className="pixel text-[10px] uppercase text-cyan"><T>{"Odds"}</T></p>
          <p className="text-muted"><T>{"Each card is a random player from the same pool for everyone. The chance of each card being:"}</T></p>
          <div className="grid grid-cols-4 gap-2 text-center">
            {(["icon", "gold", "silver", "bronze"] as Tier[]).map((k) => (
              <div key={k} className="border-4 border-edge p-2" style={{ background: LOOK[k].bg, color: LOOK[k].fg }}>
                <p className="pixel text-[9px] uppercase"><T>{TIER_LABEL[k]}</T></p>
                <p className="pixel mt-1 text-sm">{data.odds.tiers[k]}%</p>
                <p className="text-[10px] font-bold">{k === "icon" ? "90–99" : k === "gold" ? "80–89" : k === "silver" ? "70–79" : "60–69"}</p>
              </div>
            ))}
          </div>
          <p><T vars={{ p: data.odds.anyIcon }}>{"Chance of at least one Icon in your pack: {p}%."}</T></p>
          <p className="text-xs text-dim"><T>{"The best cards:"}</T> {data.odds.best.map((c) => `${c.n} ${c.r}`).join(" · ")}</p>
        </div>
      )}

      <div className="card space-y-2 p-5 text-sm">
        <p className="pixel text-[10px] uppercase text-cyan"><T>{"How it works"}</T></p>
        <ul className="list-disc space-y-1 ps-5">
          <li><T>{"Sign in and open your pack: three random players, rated 60 to 99."}</T></li>
          <li><T>{"Comment your pack on our reel (text or screenshot) with your code."}</T></li>
          <li><T vars={{ date: PACK.closesLabel }}>{"Packs can be opened until {date}."}</T></li>
          <li><T>{"The highest total wins. If two packs tie, the one opened first wins."}</T></li>
          <li><T>{"One pack per person. Extra accounts are disqualified."}</T></li>
        </ul>
        <p className="text-xs text-dim"><T>{"We only contact the winner by DM from @playrabona.app and never ask for a password or payment. Not sponsored, endorsed or administered by, or associated with, Instagram or Meta."}</T></p>
        {data ? <p className="text-xs text-dim"><T vars={{ n: data.opened }}>{"{n} packs opened so far."}</T></p> : null}
      </div>
    </div>
  );
}
