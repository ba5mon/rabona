"use client";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { useAccount } from "@/lib/account";
import { Logo } from "./Logo";
import { NamePrompt } from "./NamePrompt";
import { VipBadge } from "@/components/VipBadge";
import { useArcadeAccess } from "@/lib/arcade";
import { useApi } from "@/lib/api";
import { CoinCount } from "./Coins";
import { setLanguage, useLang } from "./I18n";
import { LANGS } from "@/lib/i18n";
import { T } from "@/components/T";

// 9×9 pixel icons ("#" = filled).
const ICONS: Record<string, string[]> = {
  // Calendar page with today ringed: two binder rings, a header bar, a marked day.
  calendar: [".#.....#.", "#########", "#########", "#.......#", "#.#.###.#", "#...#.#.#", "#.#.###.#", "#.......#", "#########"],
  infinity: [".........", ".........", ".##...##.", "#..#.#..#", "#...#...#", "#..#.#..#", ".##...##.", ".........", "........."],
  trophy: ["#########", "#.#####.#", "#.#####.#", ".#.###.#.", "...###...", "....#....", "....#....", "..#####..", "..#####.."],
  shirt: [".##...##.", "####.####", "#########", "##.###.##", "..#####..", "..#####..", "..#####..", "..#####..", "........."],
  help: ["..#####..", ".#.....#.", ".....###.", "....#....", "...#.....", "...#.....", ".........", "...#.....", "........."],
  // A medal on a ribbon: the nominees for Player of the Week, Month and Year.
  medal: ["##.....##", ".##...##.", "..##.##..", "...###...", "..#####..", ".##...##.", ".##.#.##.", ".##...##.", "..#####.."],
  star: ["....#....", "....#....", "...###...", "#########", ".#######.", "..#####..", "..##.##..", ".##...##.", ".#.....#."],
  coin: ["..#####..", ".#.....#.", "#..###..#", "#..#....#", "#..###..#", "#....#..#", "#..###..#", ".#.....#.", "..#####.."],
  ball: ["..#####..", ".#..#..#.", "#..###..#", "#.#####.#", "##.###.##", "#...#...#", "#..#.#..#", ".##...##.", "..#####.."],
  heart: [".........", ".##...##.", "####.####", "#########", "#########", ".#######.", "..#####..", "...###...", "....#...."],
  menu: [".........", "#########", "#########", ".........", "#########", "#########", ".........", "#########", "#########"],
  close: ["#.......#", "##.....##", ".##...##.", "..##.##..", "...###...", "..##.##..", ".##...##.", "##.....##", "#.......#"],
};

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
];

function PixelIcon({ name, size = 18 }: { name: string; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 9 9" shapeRendering="crispEdges" aria-hidden fill="currentColor">
      {ICONS[name].flatMap((row, y) => [...row].map((c, x) => (c === "#" ? <rect key={`${x}-${y}`} x={x} y={y} width="1" height="1" /> : null)))}
    </svg>
  );
}

function AccountChip() {
  const { data } = useAccount();
  const path = usePathname();
  if (!data) return <span className="size-9" />;
  if (!data.signedIn) {
    return (
      <Link href={`/login?callbackUrl=${encodeURIComponent(path === "/login" ? "/profile" : path)}`} className="btn-ghost whitespace-nowrap !px-3 !py-2 !text-[9px]">
        {/* "P1" only where there's room: on phones the Support heart sits beside it. */}
        <span className="hidden sm:inline">P1 </span><T>{"Sign in"}</T>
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
  return (
    <Link href="/support" title="Support RABONA" aria-label="Support RABONA"
      className="btn-ghost whitespace-nowrap !px-2.5 !py-2 !text-[9px] sm:!px-3 md:!px-2.5 xl:!px-3 md:mr-1">
      ❤️<span className="hidden sm:inline md:hidden xl:inline"> <T>{"Support"}</T></span>
    </Link>
  );
}

/**
 * The full menu: a pixel panel sliding in from the side, on every screen size. The bottom of the screen is left
 * free (it's kept for ads), so phones have no bottom bar any more.
 */
function Drawer({ open, onClose, active }: { open: boolean; onClose: () => void; active: (href: string) => boolean }) {
  const arcade = useArcadeAccess().data; // Keepy-Uppy is listed only once it's open (or for admins testing it)
  const more = MORE.filter((n) => n.href !== "/arcade" || arcade?.open || arcade?.admin);
  const wallet = useApi<{ coins: number }>(open ? "/api/economy" : null).data; // fetched when the menu opens
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => { document.removeEventListener("keydown", onKey); document.body.style.overflow = ""; };
  }, [open, onClose]);
  const item = (n: { href: string; label: string; icon: string }) => (
    <li key={n.href}>
      <Link href={n.href} onClick={onClose}
        className={`pixel flex items-center gap-3 px-4 py-3.5 text-[11px] uppercase ${active(n.href) ? "bg-card-2 text-pitch" : "text-chalk hover:bg-card-2"}`}>
        <PixelIcon name={n.icon} size={16} /><T>{n.label}</T>
      </Link>
    </li>
  );
  return (
    <div className={`fixed inset-0 z-50 ${open ? "" : "pointer-events-none"}`} aria-hidden={!open}>
      <div onClick={onClose} className={`absolute inset-0 bg-black/60 transition-opacity ${open ? "opacity-100" : "opacity-0"}`} />
      <nav aria-label="Menu" role="dialog" aria-modal="true"
        className={`absolute inset-y-0 end-0 flex w-[min(20rem,86vw)] flex-col border-s-4 border-edge bg-[#0d0a24] shadow-[-4px_0_0_#2f9e2a] transition-transform duration-200 ${open ? "translate-x-0" : "translate-x-full rtl:-translate-x-full"}`}
        style={{ paddingTop: "env(safe-area-inset-top)", paddingBottom: "env(safe-area-inset-bottom)" }}>
        <div className="flex h-16 items-center justify-between border-b-4 border-edge px-4">
          <span className="flex items-center gap-3"><span className="pixel text-[11px] uppercase text-gold"><T>{"Menu"}</T></span>
            {wallet && <Link href="/store" onClick={onClose} title="Your coins"><CoinCount coins={wallet.coins} /></Link>}</span>
          <button onClick={onClose} aria-label="Close menu" className="grid size-10 place-items-center text-muted hover:text-chalk"><PixelIcon name="close" size={14} /></button>
        </div>
        <div className="flex-1 overflow-y-auto py-2">
          {/* One big button per game. Keepy-Uppy's appears once the arcade is open (admins see it to test). */}
          <div className="mx-4 my-2 grid gap-2">
            <Link href="/play" onClick={onClose} className="btn-primary flex justify-center !py-3"><T>{"Daily RABONA"}</T></Link>
            {(arcade?.open || arcade?.admin) && (
              <Link href="/arcade" onClick={onClose} className="btn-primary flex justify-center !bg-cyan !py-3 !text-edge"><T>{"Keepy-Uppy"}</T></Link>
            )}
          </div>
          <ul className="mt-2">{NAV.map(item)}</ul>
          <ul className="mt-2 border-t-4 border-edge pt-2">{more.map(item)}</ul>
        </div>
        <LanguagePicker />
        <p className="border-t-4 border-edge px-4 py-3 text-xs text-dim">
          <Link href="/privacy" onClick={onClose} className="underline"><T>{"Privacy"}</T></Link> · <Link href="/terms" onClick={onClose} className="underline"><T>{"Terms"}</T></Link> ·{" "}
          <Link href="/refunds" onClick={onClose} className="underline"><T>{"Refunds"}</T></Link> · <Link href="/report" onClick={onClose} className="underline"><T>{"Report a question"}</T></Link>
        </p>
      </nav>
    </div>
  );
}

/** The site's language (saved in a cookie; the page reloads in it). */
function LanguagePicker() {
  const { lang } = useLang();
  return (
    <div className="border-t-4 border-edge px-4 py-3">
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
  const path = usePathname();
  const inGame = path === "/play";
  const [menu, setMenu] = useState(false);
  const closeMenu = useCallback(() => setMenu(false), []);
  const active = (href: string) => (href === "/" ? path === "/" : path.startsWith(href));
  if (path === "/coming-soon" || path === "/updating") return <>{children}</>; // the closed-site pages stand alone
  return (
    <div className="flex min-h-dvh flex-col">
      <NamePrompt />
      {/* Solid (not translucent) and padded into the iPhone status-bar area, so content never shows through above it. */}
      <header className="sticky top-0 z-30 border-b-4 border-edge bg-[#0d0a24] shadow-[0_2px_0_#2f9e2a]" style={{ paddingTop: "env(safe-area-inset-top)" }}>
        <div className="mx-auto flex h-16 max-w-5xl items-center justify-between gap-3 px-4">
          <Link href="/" aria-label="RABONA home"><Logo compact /></Link>
          {!inGame && (
            <nav className="hidden items-center gap-1 lg:flex">
              {NAV.map((n) => (
                <Link key={n.href} href={n.href}
                  className={`pixel flex items-center gap-1.5 px-2.5 py-2 text-[9px] uppercase ${active(n.href) ? "bg-card-2 text-pitch" : "text-muted hover:text-chalk"}`}>
                  <PixelIcon name={n.icon} size={12} /><T>{n.label}</T>
                </Link>
              ))}
              <Link href="/play" className="btn-primary mx-2 !px-3 !py-2 !text-[10px]"><T>{"Play"}</T></Link>
              <SupportButton />
              <AccountChip />
            </nav>
          )}
          {!inGame && (
            <div className="flex shrink-0 items-center gap-2">
              <span className="flex items-center lg:hidden"><AccountChip /></span>
              <button onClick={() => setMenu(true)} aria-label="Open menu" aria-expanded={menu}
                className="grid size-10 place-items-center border-4 border-edge bg-card-2 text-chalk hover:text-pitch">
                <PixelIcon name="menu" size={14} />
              </button>
            </div>
          )}
          {inGame && <Link href="/" className="pixel text-[10px] uppercase text-muted hover:text-chalk"><T>{"◄ Exit"}</T></Link>}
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
          <Link href="/support" className="underline hover:text-muted"><T>{"❤️ Support RABONA"}</T></Link>
        </footer>
      )}
      {!inGame && <Drawer open={menu} onClose={closeMenu} active={active} />}
    </div>
  );
}
