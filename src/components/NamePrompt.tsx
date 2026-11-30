"use client";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { api } from "@/lib/api";
import { useAccount } from "@/lib/account";
import { randomName } from "@/lib/names";
import { T } from "@/components/T";
import { PixelIcon } from "@/components/PixelIcon";
import { useT } from "@/components/I18n";
import { GoogleIcon } from "@/components/GoogleIcon";
import { signIn } from "next-auth/react";

/** Pages that should never be covered (legal pages are read by reviewers; login has its own flow). */
const QUIET = ["/privacy", "/terms", "/refunds", "/giveaway", "/login", "/admin"];

/**
 * First visit: ask once for a player name (or roll a random one). Shown while the player is still on the
 * automatic "Fan 9AA8" name and has never picked one; saving marks the name as chosen for good.
 * Players who have played before (new phone, cleared cookies) can sign in with Google here instead: that brings back
 * their account, or for a new account takes the Google name, so the prompt closes either way.
 */
export function NamePrompt() {
  const tr = useT();
  const path = usePathname();
  const { data, reload } = useAccount();
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [google, setGoogle] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const open = !done && !!data?.player?.needsName && !QUIET.some((q) => path.startsWith(q));

  useEffect(() => {
    if (!open) return;
    const t = setTimeout(() => input.current?.focus(), 50);
    document.body.style.overflow = "hidden";
    return () => {
      clearTimeout(t);
      document.body.style.overflow = "";
    };
  }, [open]);

  if (!open) return null;

  function roll() {
    setName(randomName());
    setErr(null);
    input.current?.focus();
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    const n = name.trim().replace(/\s+/g, " ");
    if (n.length < 2) {
      setErr("Type at least 2 characters, or roll a random name.");
      return;
    }
    setBusy(true);
    setErr(null);
    try {
      await api("/api/profile", { method: "PATCH", json: { name: n } });
      setDone(true);
      reload();
    } catch (e2) {
      setErr((e2 as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="fixed inset-0 z-[60] grid place-items-center bg-[#07051a]/85 p-4" role="dialog" aria-modal="true" aria-labelledby="name-title">
      <form onSubmit={save} className="card w-full max-w-md p-6 text-center anim-pop sm:p-8">
        <p className="pixel text-[10px] uppercase text-cyan"><T>{"New player"}</T></p>
        <h2 id="name-title" className="pixel mt-3 text-lg uppercase leading-relaxed text-pitch"><T>{"Pick your player name"}</T></h2>
        <p className="mt-2 text-muted"><T>{"It's how you'll appear on the high scores. You can change it later in your profile."}</T></p>
        <input
          ref={input}
          className="input-pitch mt-5 text-center"
          value={name}
          maxLength={20}
          placeholder={tr("Your name")}
          autoComplete="nickname"
          onChange={(e) => { setName(e.target.value); setErr(null); }}
          aria-label="Player name"
        />
        <button type="button" onClick={roll} className="btn-ghost mt-3 w-full"><PixelIcon name="dice" size={12} /> <T>{"Random name"}</T></button>
        {err && <p className="mt-3 text-sm text-danger"><T>{err}</T></p>}
        <button type="submit" className="btn-primary mt-4 w-full" disabled={busy}>{busy ? <T>{"Saving…"}</T> : <T>{"Let's play ▶"}</T>}</button>
        <p className="mt-3 text-xs text-dim"><T>{"2–20 letters, numbers, spaces, dots, dashes or underscores."}</T></p>
        {data?.providers?.google && (
          <>
            <div className="mt-5 flex items-center gap-3 text-xs uppercase text-dim">
              <span className="h-px flex-1 bg-white/10" /><T>{"or"}</T><span className="h-px flex-1 bg-white/10" />
            </div>
            <button type="button" disabled={google || busy}
              onClick={() => { setGoogle(true); signIn("google", { redirectTo: window.location.pathname + window.location.search }); }}
              className="mt-4 flex w-full items-center justify-center gap-3 rounded-full bg-white px-5 py-3 font-semibold text-[#1f1f1f] transition hover:bg-white/90 disabled:opacity-60">
              <GoogleIcon /> {google ? <T>{"Opening Google…"}</T> : <T>{"Continue with Google"}</T>}
            </button>
            <p className="mt-2 text-xs text-dim"><T>{"Played before? Sign in to get your streak and points back."}</T></p>
          </>
        )}
      </form>
    </div>
  );
}
