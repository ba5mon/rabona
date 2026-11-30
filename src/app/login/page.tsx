"use client";
import Link from "next/link";
import { signIn } from "next-auth/react";
import { useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { LogoMark } from "@/components/Logo";
import { useAccount } from "@/lib/account";
import { T } from "@/components/T";
import { GoogleIcon } from "@/components/GoogleIcon";

const ERRORS: Record<string, string> = {
  OAuthAccountNotLinked: "That email is already linked to a different sign-in method.",
  AccessDenied: "Sign-in was cancelled.",
  Configuration: "Sign-in isn't configured correctly on the server.",
};

export default function LoginPage() {
  return (
    <Suspense fallback={<div className="card mx-auto h-80 max-w-md animate-pulse" />}>
      <Login />
    </Suspense>
  );
}

function Login() {
  const sp = useSearchParams();
  const callbackUrl = sp.get("callbackUrl") ?? "/profile";
  const error = sp.get("error");
  const { data: account } = useAccount();
  const [devName, setDevName] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const go = (provider: string, opts?: Record<string, string>) => {
    setBusy(provider);
    signIn(provider, { redirectTo: callbackUrl, ...opts });
  };
  const p = account?.providers;
  const none = p && !p.google && !p.dev;

  return (
    <div className="mx-auto max-w-md">
      <div className="card p-7 text-center anim-rise">
        <div className="flex justify-center"><LogoMark size={52} /></div>
        <h1 className="pixel mt-4 text-lg uppercase leading-relaxed"><T>{"Join the squad"}</T></h1>
        <p className="mt-3 text-muted">
          <T>{"Sign in to keep your streak and stats on every device, appear under your name on the tables, and unlock RABONA Unlimited."}</T>
        </p>
        {account?.signedIn && (
          <p className="mt-4 rounded-xl bg-pitch/10 px-4 py-2 text-sm text-pitch"><T>{"You're signed in as"}</T> {account.name ?? account.email}. <Link href="/profile" className="underline"><T>{"Go to profile"}</T></Link></p>
        )}
        {error && <p className="mt-4 rounded-xl bg-danger/10 px-4 py-2 text-sm text-danger">{ERRORS[error] ?? <T>{"Sign-in failed. Please try again."}</T>}</p>}

        <div className="mt-6 space-y-3">
          {p?.google && (
            <button onClick={() => go("google")} disabled={!!busy}
              className="flex w-full items-center justify-center gap-3 rounded-full bg-white px-5 py-3 font-semibold text-[#1f1f1f] transition hover:bg-white/90 disabled:opacity-60">
              <GoogleIcon /> {busy === "google" ? <T>{"Opening Google…"}</T> : <T>{"Continue with Google"}</T>}
            </button>
          )}
          {p?.dev && !p.google && (
            <>
              <button disabled className="flex w-full cursor-not-allowed items-center justify-center gap-3 rounded-full bg-white/80 px-5 py-3 font-semibold text-[#1f1f1f] opacity-50">
                <GoogleIcon /> <T>{"Continue with Google"}</T>
              </button>
              <p className="text-xs text-gold"><T>{"Greyed out until AUTH_GOOGLE_ID / AUTH_GOOGLE_SECRET are added to .env.local (visible locally only)."}</T></p>
            </>
          )}
          {none && <p className="text-sm text-gold"><T>{"Google sign-in isn't configured. Add AUTH_GOOGLE_ID and AUTH_GOOGLE_SECRET to the server environment."}</T></p>}
          {!account && <div className="h-28 animate-pulse rounded-2xl bg-white/5" />}
        </div>

        {p?.dev && (
          <form className="mt-6 rounded-2xl border border-dashed border-gold/40 p-4 text-left"
            onSubmit={(e) => { e.preventDefault(); if (devName.trim().length >= 2) go("dev", { name: devName.trim() }); }}>
            <p className="text-xs font-bold uppercase tracking-[.16em] text-gold"><T>{"Local test sign-in"}</T></p>
            <p className="mt-1 text-xs text-muted"><T>{"Only on localhost, never in production. For testing extra accounts without a Google login."}</T></p>
            <div className="mt-3 flex gap-2">
              <input className="input-pitch !py-2 !text-base" placeholder="Test player name" value={devName} maxLength={20} onChange={(e) => setDevName(e.target.value)} />
              <button className="btn-ghost shrink-0 !py-2" disabled={devName.trim().length < 2 || !!busy}><T>{"Sign in"}</T></button>
            </div>
          </form>
        )}

        <p className="mt-6 text-xs text-dim">
          <T>{"By continuing you agree to the"}</T> <Link href="/terms" className="underline"><T>{"Terms"}</T></Link> <T>{"and"}</T> <Link href="/privacy" className="underline"><T>{"Privacy Policy"}</T></Link>.
        </p>
        <p className="mt-2 text-xs text-dim">
          <T>{"No account needed for the daily game. Signing in keeps today's progress on this device and links it to your account."}</T>
        </p>
      </div>
    </div>
  );
}
