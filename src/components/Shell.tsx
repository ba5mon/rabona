"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useAccount } from "@/lib/account";
import { Logo } from "./Logo";

const NAV = [
  { href: "/", label: "Today", icon: "M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z" },
  { href: "/unlimited", label: "Unlimited", icon: "M18.2 7.8a6 6 0 1 1 0 8.4L12 12 5.8 7.8a6 6 0 1 0 0 8.4L12 12z" },
  { href: "/leaderboard", label: "Tables", icon: "M4 20V10m6 10V4m6 16v-7m4 7H2" },
  { href: "/profile", label: "Profile", icon: "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zm-8 9a8 8 0 0 1 16 0" },
  { href: "/how-to-play", label: "Rules", icon: "M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20zm0-6v.01M12 13a2.5 2.5 0 1 0-2.5-2.5" },
];

function Icon({ d }: { d: string }) {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d={d} />
    </svg>
  );
}

function AccountChip() {
  const { data } = useAccount();
  const path = usePathname();
  if (!data) return <span className="size-8" />;
  if (!data.signedIn) {
    return (
      <Link href={`/login?callbackUrl=${encodeURIComponent(path === "/login" ? "/profile" : path)}`}
        className="rounded-full border border-line-strong px-3.5 py-1.5 text-sm font-semibold text-chalk hover:bg-white/5">
        Sign in
      </Link>
    );
  }
  const initial = (data.name ?? data.email ?? "?").trim().charAt(0).toUpperCase();
  return (
    <Link href="/profile" title={`Signed in as ${data.name ?? data.email}`} className="relative grid size-9 place-items-center overflow-hidden rounded-full border border-line-strong bg-card-2 font-bold">
      {data.image ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={data.image} alt="" className="size-full object-cover" referrerPolicy="no-referrer" />
      ) : initial}
      {data.subscription?.active && <span className="absolute -bottom-0.5 -right-0.5 size-3 rounded-full border-2 border-bg bg-gold" title="Unlimited" />}
    </Link>
  );
}

export function Shell({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  const inGame = path === "/play";
  const active = (href: string) => (href === "/" ? path === "/" : path.startsWith(href));
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="sticky top-0 z-30 border-b border-line bg-bg/75 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-5xl items-center justify-between px-4">
          <Link href="/" aria-label="RABONA home"><Logo compact /></Link>
          {!inGame && (
            <nav className="hidden items-center gap-1 sm:flex">
              {NAV.map((n) => (
                <Link key={n.href} href={n.href}
                  className={`rounded-full px-4 py-2 text-sm font-semibold transition-colors ${active(n.href) ? "bg-white/8 text-chalk" : "text-muted hover:text-chalk"}`}>
                  {n.label}
                </Link>
              ))}
              <Link href="/play" className="btn-primary ml-2 mr-2 !py-2 !px-5 text-sm">Play</Link>
              <AccountChip />
            </nav>
          )}
          {!inGame && <div className="sm:hidden"><AccountChip /></div>}
          {inGame && <Link href="/" className="text-sm font-semibold text-muted hover:text-chalk">Exit</Link>}
        </div>
      </header>
      <main className={`mx-auto w-full max-w-5xl flex-1 px-4 pt-6 ${inGame ? "pb-10" : "pb-28 sm:pb-16"}`}>{children}</main>
      {!inGame && (
        <footer className="mx-auto -mt-20 w-full max-w-5xl px-4 pb-28 text-xs text-dim sm:mt-0 sm:pb-8">
          RABONA is an independent fan game about association football. Daily reset 00:00 UTC. ·{" "}
          <Link href="/privacy" className="underline hover:text-muted">Privacy</Link> ·{" "}
          <Link href="/terms" className="underline hover:text-muted">Terms</Link>
        </footer>
      )}
      {!inGame && (
        <nav className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-bg/90 backdrop-blur-md sm:hidden" style={{ paddingBottom: "env(safe-area-inset-bottom)" }}>
          <div className="grid grid-cols-5">
            {NAV.map((n) => (
              <Link key={n.href} href={n.href} className={`flex flex-col items-center gap-1 py-2.5 text-[.68rem] font-semibold ${active(n.href) ? "text-pitch" : "text-muted"}`}>
                <Icon d={n.icon} />
                {n.label}
              </Link>
            ))}
          </div>
        </nav>
      )}
    </div>
  );
}
