"use client";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { useAccount } from "@/lib/account";
import { Logo } from "./Logo";
import { NamePrompt } from "./NamePrompt";
import { VipBadge } from "@/components/VipBadge";
import { useArcadeAccess } from "@/lib/arcade";
import { useGolazoAccess } from "@/lib/golazo";
import { useApi } from "@/lib/api";
import { CoinCount } from "./Coins";
import { PixelIcon } from "./PixelIcon";
import { LiveCountdown } from "./Countdown";
import { setLanguage, useLang, useT } from "./I18n";
import { LANGS } from "@/lib/i18n";
import { T } from "@/components/T";

// 9×9 pixel icons ("#" = filled).

/** The main sections: in the header on wide screens and at the top of the menu drawer. */
const NAV = [
  { href: "/", label: "Today", icon: "calendar" },
  { href: "/unlimited", label: "Unlimited", icon: "infinity" },
  { href: "/nominees", label: "Nominees", icon: "medal" },
  { href: "/leaderboard", label: "Scores", icon: "trophy" },
  { href: "/profile", label: "Player", icon: "shirt" },
];
/** The rest, in the drawer only. */
const MORE = [
  { href: "/achievements", label: "Achievements", icon: "star" },
  { href: "/store", label: "Store", icon: "coin" },
  { href: "/arcade", label: "Keepy-Uppy", icon: "ball" },
  { href: "/how-to-play", label: "Rules", icon: "help" },
  { href: "/support", label: "Support RABONA", icon: "heart" },
  { href: "/redeem", label: "Redeem voucher", icon: "ticket" },
];

function AccountChip() {
  const tr = useT();
  const { data } = useAccount();
  const path = usePathname();
  if (!data) return <span className="size-9" />;
  if (!data.signedIn) {
    return (
      <Link href={`/login?callbackUrl=${encodeURIComponent(path === "/login" ? "/profile" : path)}`} title={tr("Sign in")} aria-label={tr("Sign in")}
        className="btn-ghost whitespace-nowrap !px-2.5 !py-2 !text-[9px] sm:!px-3">
        {/* Phones: a player icon (the Support heart and the menu sit beside it, and "Sign in" is long in some languages). */}
        <span className="sm:hidden"><PixelIcon name="user" size={12} /></span>
        <span className="hidden sm:inline">P1 <T>{"Sign in"}</T></span>
      </Link>
    );
  }
  const initial = (data.name ?? data.email ?? "?").trim().charAt(0).toUpperCase();
  return (
    <Link href="/profile" title={`Signed in as ${data.name ?? data.email}`}
      className="pixel relative grid size-9 place-items-center overflow-visible border-4 border-edge bg-card-2 text-xs text-pitch">
      {data.image ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={data.image} alt="" className="size-full object-cover [image-rendering:pixelated]" referrerPolicy="no-referrer" />
      ) : initial}
      {data.subscription?.active && <VipBadge className="absolute -bottom-2.5 left-1/2 -translate-x-1/2 !px-0.5 !text-[6px]" />}
    </Link>
  );
}

/** For everyone, signed in or not, with or without Unlimited. Sits just before Sign in / the account chip. */
function SupportButton() {
  const tr = useT();
  return (
    <Link href="/support" title={tr("Support RABONA")} aria-label={tr("Support RABONA")}
      className="btn-ghost whitespace-nowrap !gap-1.5 !px-2.5 !py-2 !text-[9px] sm:!px-3">
      <span className="text-pink"><PixelIcon name="heart" size={12} /></span><span className="hidden sm:inline lg:hidden xl:inline"><T>{"Support"}</T></span>
    </Link>
  );
}

/** The games, big, at the top of the menu. */
const GAMES = [
  { key: "rabona", href: "/play", title: "Daily RABONA", line: "7 questions a day. Name the one nobody else will.", icon: "bulb", tone: "pitch" },
  { key: "golazo", href: "/golazo", title: "Daily GOLAZO", line: "Beat five defenders with five answers, then score.", icon: "boot", tone: "gold" },
  { key: "keepy", href: "/arcade", title: "Keepy-Uppy", line: "Tap to keep the ball up. Mind the wind!", icon: "ball", tone: "cyan" },
  { key: "manager", href: "/manager", title: "RABONA Manager", line: "Sign real footballers and face other managers every day.", icon: "board", tone: "pink" },
] as const;

/**
 * The full menu: the screen fills from the menu button in chunky pixel steps, then the games and sections drop in
 * one after another. The games come first as big cards (one that is coming soon can't be
 * opened yet); the rest of the site follows as tiles. Closing shrinks it back into the button.
 */
function Drawer({ open, onClose, active, origin }: { open: boolean; onClose: () => void; active: (href: string) => boolean; origin: { x: number; y: number } }) {
  const tr = useT();
  // Keepy-Uppy is live; its card hides only if the arcade says it's closed (and you're not an admin testing it).
  const arcade = useArcadeAccess().data;
  const showKeepy = !arcade || arcade.open || arcade.admin;
  const tiles = [...NAV, ...MORE.filter((n) => n.href !== "/arcade")];
  const wallet = useApi<{ coins: number }>(open ? "/api/economy" : null).data; // fetched when the menu opens
  const closeRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!open) return;
    // Keyboard and screen-reader users land in the menu; closing returns them to the menu button.
    const back = document.activeElement as HTMLElement | null;
    closeRef.current?.focus({ preventScroll: true });
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => { document.removeEventListener("keydown", onKey); document.body.style.overflow = ""; back?.focus?.({ preventScroll: true }); };
  }, [open, onClose]);
  let i = 0; // the order things drop in
  // DAILY GOLAZO is locked ("coming soon") for players: their card can't be opened. Admins can open it to test it.
  const golazo = useGolazoAccess().data;
  // RABONA Manager the same way (MANAGER_OPEN / MANAGER_OPEN_AT).
  const manager = useApi<{ open: boolean; admin: boolean; opensIn: number | null }>("/api/manager").data;
  const games = GAMES.filter((g) => g.key !== "keepy" || showKeepy).map((g) => {
    const a = g.key === "golazo" ? golazo : g.key === "manager" ? manager : null;
    if (!a && g.key !== "golazo" && g.key !== "manager") return { ...g, soon: false, opensIn: null };
    return { ...g, soon: !a?.open, href: a?.open || a?.admin ? g.href : null, opensIn: a?.opensIn ?? null };
  });
  return (
    <nav aria-label={tr("Menu")} role="dialog" aria-modal="true" aria-hidden={!open} inert={!open}
      className={`menu-sheet fixed inset-0 z-50 flex flex-col ${open ? "open" : ""}`}
      style={{ "--mx": `${origin.x}px`, "--my": `${origin.y}px`, paddingTop: "env(safe-area-inset-top)", paddingBottom: "env(safe-area-inset-bottom)" } as React.CSSProperties}>
      {/* The top bar lines up with the site header, so the close button sits exactly where the menu button was. */}
      <div className="border-b-4 border-edge shadow-[0_2px_0_#2f9e2a]">
        <div className="mx-auto flex h-16 max-w-5xl items-center justify-between gap-3 px-4 xl:max-w-7xl">
          <span className="flex items-center gap-3">
            <span className="pixel text-[11px] uppercase text-gold"><T>{"Menu"}</T></span>
            {wallet && <Link href="/store" onClick={onClose} title={tr("Your coins")}><CoinCount coins={wallet.coins} /></Link>}
          </span>
          <button ref={closeRef} onClick={onClose} aria-label={tr("Close menu")}
            className="grid size-10 place-items-center border-4 border-edge bg-card-2 text-chalk hover:text-pitch"><PixelIcon name="close" size={14} /></button>
        </div>
      </div>
      <div className="flex-1 overflow-y-auto">
        <div className="mx-auto w-full max-w-5xl px-4 py-5 xl:max-w-7xl">
          <p className="menu-in pixel mb-3 text-[9px] uppercase text-dim" style={{ "--i": i++ } as React.CSSProperties}><T>{"Our games"}</T></p>
          <div className={`grid gap-3 md:grid-cols-2 ${games.length === 3 ? "lg:grid-cols-3" : games.length === 4 ? "xl:grid-cols-4" : ""}`}>
            {games.map((g) => {
              const body = (
                <>
                  <span className="game-card-icon"><PixelIcon name={g.icon} size={30} /></span>
                  <span className="min-w-0 flex-1">
                    <span className="pixel block text-[13px] uppercase leading-snug"><T>{g.title}</T></span>
                    {g.soon && (g.opensIn != null
                      // a launch date is set (GOLAZO_OPEN_AT, MANAGER_OPEN_AT): count down to it
                      ? <span className="pixel mt-2 inline-flex items-center gap-1.5 border-2 border-edge bg-edge/40 px-1.5 py-1 text-[8px] uppercase"><T>{"Kick-off in"}</T> <LiveCountdown ms={g.opensIn} className="text-[11px] normal-case" /></span>
                      : <span className="pixel mt-2 inline-block border-2 border-edge bg-edge/40 px-1.5 py-1 text-[8px] uppercase"><T>{"Coming soon"}</T></span>)}
                    <span className="mt-1.5 block text-[15px] leading-snug opacity-85"><T>{g.line}</T></span>
                  </span>
                  {g.href ? <span className="pixel text-[14px] rtl:-scale-x-100" aria-hidden>►</span> : <PixelIcon name="lock" size={16} className="shrink-0 opacity-70" />}
                </>
              );
              const style = { "--i": i++ } as React.CSSProperties;
              return g.href ? (
                <Link key={g.key} href={g.href} onClick={onClose} style={style}
                  className={`menu-in game-card game-${g.tone} ${active(g.href) ? "is-here" : ""} ${g.soon ? "is-preview" : ""}`}>{body}</Link>
              ) : (
                <div key={g.key} style={style} aria-disabled="true" className={`menu-in game-card game-${g.tone} is-soon`}>{body}</div>
              );
            })}
          </div>
          <p className="menu-in pixel mb-3 mt-7 text-[9px] uppercase text-dim" style={{ "--i": i++ } as React.CSSProperties}><T>{"More"}</T></p>
          <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
            {tiles.map((n) => (
              <li key={n.href} className="menu-in" style={{ "--i": i++ } as React.CSSProperties}>
                <Link href={n.href} onClick={onClose}
                  className={`pixel flex h-full items-center gap-3 border-4 border-edge px-3 py-3.5 text-[10px] uppercase leading-snug ${active(n.href) ? "bg-card-2 text-pitch" : "bg-[#120e2e] text-chalk hover:bg-card-2"}`}>
                  <PixelIcon name={n.icon} size={16} className="shrink-0" /><T>{n.label}</T>
                </Link>
              </li>
            ))}
          </ul>
          <div className="menu-in mt-7 border-4 border-edge bg-[#120e2e]" style={{ "--i": i++ } as React.CSSProperties}><LanguagePicker /></div>
          <p className="menu-in mt-4 text-xs text-dim" style={{ "--i": i++ } as React.CSSProperties}>
            <Link href="/privacy" onClick={onClose} className="underline"><T>{"Privacy"}</T></Link> · <Link href="/terms" onClick={onClose} className="underline"><T>{"Terms"}</T></Link> ·{" "}
            <Link href="/refunds" onClick={onClose} className="underline"><T>{"Refunds"}</T></Link> · <Link href="/report" onClick={onClose} className="underline"><T>{"Report a question"}</T></Link>
          </p>
        </div>
      </div>
    </nav>
  );
}

/** The site's language (saved in a cookie; the page reloads in it). */
function LanguagePicker() {
  const { lang } = useLang();
  return (
    <div className="px-4 py-3">
      <p className="pixel mb-2 text-[9px] uppercase text-dim"><T>Language</T></p>
      <div className="flex flex-wrap gap-1.5">
        {LANGS.map((l) => (
          <button key={l.code} onClick={() => l.code !== lang && setLanguage(l.code)} aria-pressed={l.code === lang} lang={l.code}
            className={`border-2 px-2 py-1 text-sm ${l.code === lang ? "border-pitch bg-pitch/15 text-pitch" : "border-edge text-muted hover:text-chalk"}`}>{l.name}</button>
        ))}
      </div>
    </div>
  );
}

export function Shell({ children }: { children: React.ReactNode }) {
  const tr = useT();
  const path = usePathname();
  // The game screens: no nav, menu or footer, just the logo and an Exit button.
  const inGame = ["/play", "/unlimited", "/arcade", "/golazo/play"].includes(path);
  const [menu, setMenu] = useState(false);
  const [origin, setOrigin] = useState({ x: 0, y: 0 }); // where the menu grows from: the centre of the menu button
  const closeMenu = useCallback(() => setMenu(false), []);
  const active = (href: string) => (href === "/" ? path === "/" : path.startsWith(href));
  if (path === "/coming-soon" || path === "/updating") return <>{children}</>; // the closed-site pages stand alone
  return (
    <div className="flex min-h-dvh flex-col">
      <NamePrompt />
      {/* Solid (not translucent) and padded into the iPhone status-bar area, so content never shows through above it. */}
      <header className="sticky top-0 z-30 border-b-4 border-edge bg-[#0d0a24] shadow-[0_2px_0_#2f9e2a]" style={{ paddingTop: "env(safe-area-inset-top)" }}>
        <div className="mx-auto flex h-16 max-w-5xl items-center justify-between gap-3 px-4 xl:max-w-7xl">
          <Link href="/" aria-label={tr("RABONA home")}><Logo compact /></Link>
          {!inGame && (
            <nav className="hidden items-center gap-1 lg:flex">
              {NAV.map((n) => (
                <Link key={n.href} href={n.href} title={tr(n.label)}
                  className={`pixel flex items-center gap-1.5 px-2.5 py-2 text-[9px] uppercase ${active(n.href) ? "bg-card-2 text-pitch" : "text-muted hover:text-chalk"}`}>
                  {/* Labels from 1280 px (the header widens there); icons alone between 1024 and 1280 px, where five labels don't fit in every language. */}
                  <PixelIcon name={n.icon} size={12} /><span className="hidden xl:inline"><T>{n.label}</T></span>
                </Link>
              ))}
              <Link href="/play" className="btn-primary mx-2 !px-3 !py-2 !text-[10px]"><T>{"Play"}</T></Link>
              <SupportButton />
              <AccountChip />
            </nav>
          )}
          {!inGame && (
            <div className="flex shrink-0 items-center gap-2">
              <span className="flex items-center gap-2 lg:hidden"><SupportButton /><AccountChip /></span>
              <button onClick={(e) => {
                  // Place the circle on the button first and open a frame later, so it grows from here instead of sliding over.
                  const r = e.currentTarget.getBoundingClientRect();
                  setOrigin({ x: r.left + r.width / 2, y: r.top + r.height / 2 });
                  requestAnimationFrame(() => requestAnimationFrame(() => setMenu(true)));
                }} aria-label={tr("Open menu")} aria-expanded={menu}
                className="grid size-10 place-items-center border-4 border-edge bg-card-2 text-chalk hover:text-pitch">
                <PixelIcon name="menu" size={14} />
              </button>
            </div>
          )}
          {inGame && <Link href="/" className="btn-ghost !px-3 !py-2 !text-[10px]"><span aria-hidden className="rtl:-scale-x-100">◄</span><T>{"Exit"}</T></Link>}
        </div>
      </header>
      <main className={`mx-auto w-full max-w-5xl flex-1 px-4 pt-6 ${inGame ? "pb-10" : "pb-16"}`}>{children}</main>
      {!inGame && (
        <footer className="mx-auto w-full max-w-5xl px-4 pb-8 text-sm text-dim">
          <T>{"RABONA is an independent fan game about association football. Daily reset 00:00 UTC. ·"}</T>{" "}
          <Link href="/privacy" className="underline hover:text-muted"><T>{"Privacy"}</T></Link> ·{" "}
          <Link href="/terms" className="underline hover:text-muted"><T>{"Terms"}</T></Link> ·{" "}
          <Link href="/refunds" className="underline hover:text-muted"><T>{"Refunds"}</T></Link> ·{" "}
          <Link href="/report" className="underline hover:text-muted"><T>{"Report a question"}</T></Link> ·{" "}
          <Link href="/support" className="underline hover:text-muted"><T>{"Support RABONA"}</T></Link>
        </footer>
      )}
      {!inGame && <Drawer open={menu} onClose={closeMenu} active={active} origin={origin} />}
    </div>
  );
}
