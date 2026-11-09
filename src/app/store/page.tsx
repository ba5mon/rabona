"use client";
import Link from "next/link";
import { useState } from "react";
import { CoinCount } from "@/components/Coins";
import { KitAvatar } from "@/components/KitAvatar";
import { PlayerAvatar, PlayerName } from "@/components/PlayerAvatar";
import { useAccount } from "@/lib/account";
import { api, ApiError, useApi } from "@/lib/api";
import { decodeAvatar, encodeAvatar, type Pattern } from "@/lib/shared";
import { SLOTS, type Look, type Slot, type StoreItem, FLAIR_COLORS } from "@/lib/store-items";
import { T } from "@/components/T";
import { PixelIcon } from "@/components/PixelIcon";

interface StoreState { coins: number; owned: string[]; equipped: Record<string, string>; look: Look; avatar: string; items: StoreItem[] }

export default function StorePage() {
  const [slot, setSlot] = useState<Slot>("pattern");
  const { data, loading, error, reload } = useApi<StoreState>("/api/store");
  const [state, setState] = useState<Omit<StoreState, "items"> | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const account = useAccount().data;
  const name = account?.player?.name ?? "You";

  if (loading && !data) return <div className="card h-72 animate-pulse" />;
  if (error || !data) return <p className="card p-6 text-danger">{error?.message ?? <T>{"Couldn't load the store."}</T>} <button className="underline" onClick={reload}><T>{"Retry"}</T></button></p>;
  const s = state ?? data;

  const act = async (key: string, body: object, done: string) => {
    setBusy(key); setMsg(null);
    try { setState(await api<Omit<StoreState, "items">>("/api/store", { method: "POST", json: body })); setMsg({ ok: true, text: done }); }
    catch (e) { setMsg({ ok: false, text: e instanceof ApiError ? e.message : "Something went wrong." }); }
    finally { setBusy(null); }
  };

  const items = data.items.filter((i) => i.slot === slot);
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="pixel text-xl uppercase leading-relaxed text-pitch sm:text-2xl"><T>{"Store"}</T></h1>
          <p className="mt-2 text-muted"><T>{"Spend the coins you earn from"}</T> <Link href="/achievements" className="text-cyan underline"><T>{"achievements, tasks and rankings"}</T></Link><T>{". Coins can't be bought."}</T></p>
        </div>
        <div className="card flex items-center gap-4 px-4 py-3">
          <PlayerAvatar avatar={s.avatar} look={s.look} size={40} />
          <span className="min-w-0">
            <PlayerName name={name} look={s.look} className="block font-semibold" />
            <CoinCount coins={s.coins} />
          </span>
        </div>
      </div>

      <div className="-mx-4 overflow-x-auto px-4">
        <div className="flex w-max border-4 border-edge bg-[#0b0822]" role="tablist">
          {SLOTS.map((t) => (
            <button key={t.id} role="tab" aria-selected={slot === t.id} onClick={() => { setSlot(t.id); setMsg(null); }}
              className={`pixel whitespace-nowrap px-3 py-3 text-[9px] uppercase ${slot === t.id ? "bg-pitch text-edge" : "text-muted hover:text-chalk"}`}><T>{t.label}</T></button>
          ))}
        </div>
      </div>
      <p className="text-sm text-dim"><T>{SLOTS.find((t) => t.id === slot)!.blurb}</T>{(slot === "pattern" || slot === "color") && <> <T>{"· once bought, pick it on your"}</T> <Link href="/profile" className="text-cyan underline"><T>{"profile"}</T></Link></>}</p>
      {msg && <p className={`text-sm ${msg.ok ? "text-pitch" : "text-danger"}`} aria-live="polite"><T>{msg.text}</T></p>}

      <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
        {items.map((it) => {
          const owned = s.owned.includes(it.id);
          const worn = s.equipped[it.slot] === it.id || (it.slot === "pattern" && decodeAvatar(s.avatar).pattern === it.value) || (it.slot === "color" && String(decodeAvatar(s.avatar).color) === it.value);
          const short = s.coins < it.price;
          return (
            <li key={it.id} className="card flex flex-col items-center gap-3 p-4 text-center">
              <div className="grid h-20 place-items-center"><Preview item={it} avatar={s.avatar} look={s.look} name={name} /></div>
              <p className="pixel text-[10px] uppercase leading-relaxed text-chalk"><T>{it.name}</T></p>
              {!owned ? (
                <button className="btn-primary w-full !py-2 !text-[9px]" disabled={short || busy === it.id}
                  onClick={() => act(it.id, { buy: it.id }, `${it.name} is yours!`)}>
                  {busy === it.id ? "…" : <CoinCount coins={it.price} className="text-edge" />}
                </button>
              ) : it.slot === "pattern" || it.slot === "color" ? (
                <Link href="/profile" className="btn-ghost w-full !py-2 !text-[9px]">{worn ? <T>{"Wearing"}</T> : <T>{"Use on profile"}</T>}</Link>
              ) : worn ? (
                <button className="btn-ghost w-full !py-2 !text-[9px]" disabled={busy === it.id}
                  onClick={() => act(it.id, { equip: { slot: it.slot, id: null } }, "Taken off.")}><T>{"Take off"}</T></button>
              ) : (
                <button className="btn-primary w-full !py-2 !text-[9px]" disabled={busy === it.id}
                  onClick={() => act(it.id, { equip: { slot: it.slot, id: it.id } }, `Wearing ${it.name}.`)}><T>{"Equip"}</T></button>
              )}
              {!owned && short && <p className="-mt-1 text-[11px] text-dim">{it.price - s.coins} <T>{"more coins"}</T></p>}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/** What the item looks like on you. */
function Preview({ item, avatar, look, name }: { item: StoreItem; avatar: string; look: Look; name: string }) {
  const a = decodeAvatar(avatar);
  if (item.slot === "pattern") return <KitAvatar avatar={encodeAvatar({ ...a, pattern: item.value as Pattern })} size={64} />;
  if (item.slot === "color") return <KitAvatar avatar={encodeAvatar({ ...a, color: Number(item.value) })} size={64} />;
  if (item.slot === "bg") return <PlayerAvatar avatar={avatar} look={{ ...look, bg: item.value }} size={52} />;
  if (item.slot === "frame") return <PlayerAvatar avatar={avatar} look={{ ...look, frame: item.value }} size={52} />;
  if (item.slot === "name") return <PlayerName name={name} look={{ name: item.value }} className="pixel max-w-full text-[11px] uppercase" />;
  return <span style={{ color: FLAIR_COLORS[item.value] }}><PixelIcon name={item.value} size={48} /></span>;
}
