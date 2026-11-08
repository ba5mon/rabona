"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useAccount } from "@/lib/account";
import { Logo } from "./Logo";
import { NamePrompt } from "./NamePrompt";
import { VipBadge } from "@/components/VipBadge";
import { showSupport } from "@/lib/support";

// 9×9 pixel icons ("#" = filled).
const ICONS: Record<string, string[]> = {
  // Calendar page with today ringed: two binder rings, a header bar, a marked day.
  calendar: [".#.....#.", "#########", "#########", "#.......#", "#.#.###.#", "#...#.#.#", "#.#.###.#", "#.......#", "#########"],
  infinity: [".........", ".........", ".##...##.", "#..#.#..#", "#...#...#", "#..#.#..#", ".##...##.", ".........", "........."],
  trophy: ["#########", "#.#####.#", "#.#####.#", ".#.###.#.", "...###...", "....#....", "....#....", "..#####..", "..#####.."],
  shirt: [".##...##.", "####.####", "#########", "##.###.##", "..#####..", "..#####..", "..#####..", "..#####..", "........."],
  help: ["..#####..", ".#.....#.", ".....###.", "....#....", "...#.....", "...#.....", ".........", "...#.....", "........."],
};

const NAV = [
  { href: "/", label: "Today", icon: "calendar" },
  { href: "/unlimited", label: "Unlimited", icon: "infinity" },
  { href: "/leaderboard", label: "Scores", icon: "trophy" },
  { href: "/profile", label: "Player", icon: "shirt" },
  { href: "/how-to-play", label: "Rules", icon: "help" },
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
        <span className="hidden sm:inline">P1 </span>Sign in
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

/** Free players only (Unlimited players already support RABONA). Sits just before Sign in / the account chip. */
function SupportButton() {
  return (
    <Link href="/support" title="Support RABONA" aria-label="Support RABONA"
      className="btn-ghost whitespace-nowrap !px-2.5 !py-2 !text-[9px] sm:!px-3 md:!px-2.5 xl:!px-3 md:mr-1">
      ❤️<span className="hidden sm:inline md:hidden xl:inline"> Support</span>
    </Link>
  );
}

export function Shell({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  const { data: account } = useAccount();
  const support = showSupport(account);
  const inGame = path === "/play";
  const active = (href: string) => (href === "/" ? path === "/" : path.startsWith(href));
  if (path === "/coming-soon") return <>{children}</>; // the pre-launch teaser stands alone
  return (
    <div className="flex min-h-dvh flex-col">
      <NamePrompt />
      {/* Solid (not translucent) and padded into the iPhone status-bar area, so content never shows through above it. */}
      <header className="sticky top-0 z-30 border-b-4 border-edge bg-[#0d0a24] shadow-[0_2px_0_#2f9e2a]" style={{ paddingTop: "env(safe-area-inset-top)" }}>
        <div className="mx-auto flex h-16 max-w-5xl items-center justify-between gap-3 px-4">
          <Link href="/" aria-label="RABONA home"><Logo compact /></Link>
          {!inGame && (
            <nav className="hidden items-center gap-1 md:flex">
              {NAV.map((n) => (
                <Link key={n.href} href={n.href}
                  className={`pixel flex items-center gap-1.5 px-2.5 py-2 text-[9px] uppercase ${active(n.href) ? "bg-card-2 text-pitch" : "text-muted hover:text-chalk"}`}>
                  <PixelIcon name={n.icon} size={12} />{n.label}
                </Link>
              ))}
              <Link href="/play" className="btn-primary mx-2 !px-3 !py-2 !text-[10px]">Play</Link>
              {support && <SupportButton />}
              <AccountChip />
            </nav>
          )}
          {!inGame && <div className="flex shrink-0 items-center gap-2 md:hidden">{support && <SupportButton />}<AccountChip /></div>}
          {inGame && <Link href="/" className="pixel text-[10px] uppercase text-muted hover:text-chalk">◄ Exit</Link>}
        </div>
      </header>
      <main className={`mx-auto w-full max-w-5xl flex-1 px-4 pt-6 ${inGame ? "pb-10" : "pb-28 md:pb-16"}`}>{children}</main>
      {!inGame && (
        <footer className="mx-auto -mt-20 w-full max-w-5xl px-4 pb-28 text-sm text-dim md:mt-0 md:pb-8">
          RABONA is an independent fan game about association football. Daily reset 00:00 UTC. ·{" "}
          <Link href="/privacy" className="underline hover:text-muted">Privacy</Link> ·{" "}
          <Link href="/terms" className="underline hover:text-muted">Terms</Link> ·{" "}
          <Link href="/refunds" className="underline hover:text-muted">Refunds</Link> ·{" "}
          <Link href="/report" className="underline hover:text-muted">Report a question</Link>
        </footer>
      )}
      {!inGame && (
        <nav className="fixed inset-x-0 bottom-0 z-30 border-t-4 border-edge bg-[#0d0a24] shadow-[0_-2px_0_#2f9e2a] md:hidden" style={{ paddingBottom: "env(safe-area-inset-bottom)" }}>
          <div className="grid grid-cols-5">
            {NAV.map((n) => (
              <Link key={n.href} href={n.href} className={`pixel flex flex-col items-center gap-1.5 py-2.5 text-[7px] uppercase ${active(n.href) ? "bg-card-2 text-pitch" : "text-muted"}`}>
                <PixelIcon name={n.icon} />
                {n.label}
              </Link>
            ))}
          </div>
        </nav>
      )}
    </div>
  );
}
