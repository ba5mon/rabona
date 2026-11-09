"use client";
import { useEffect, useState } from "react";
import { T } from "@/components/T";

type BeforeInstallPromptEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> };

const DISMISS_KEY = "rb_install_dismissed";
const DISMISS_DAYS = 30;

/**
 * A small "Add RABONA to your home screen" card for phone visitors who haven't installed it yet.
 * Android/Chrome: uses the browser's install prompt. iPhone/iPad Safari has no prompt, so it explains
 * Share → Add to Home Screen. Hidden once installed, on desktop, and for 30 days after "Not now".
 */
export function InstallPrompt() {
  const [android, setAndroid] = useState<BeforeInstallPromptEvent | null>(null);
  const [ios, setIos] = useState(false);
  const [hidden, setHidden] = useState(true);

  useEffect(() => {
    const standalone = window.matchMedia("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone;
    let dismissed = false;
    try {
      dismissed = Date.now() - Number(localStorage.getItem(DISMISS_KEY) ?? 0) < DISMISS_DAYS * 864e5;
    } catch {}
    // The service worker (public/sw.js) shows reminders; registering it also lets Android offer to install.
    navigator.serviceWorker?.register("/sw.js").catch(() => {});
    if (standalone || dismissed) return;
    const ua = navigator.userAgent;
    const isIos = /iPhone|iPad|iPod/.test(ua) || (ua.includes("Macintosh") && navigator.maxTouchPoints > 1);
    if (isIos && /Safari/.test(ua) && !/CriOS|FxiOS|EdgiOS/.test(ua)) {
      setIos(true);
      setHidden(false);
    }
    const onPrompt = (e: Event) => {
      e.preventDefault();
      setAndroid(e as BeforeInstallPromptEvent);
      setHidden(false);
    };
    const onInstalled = () => setHidden(true);
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  if (hidden || (!android && !ios)) return null;

  function dismiss() {
    try { localStorage.setItem(DISMISS_KEY, String(Date.now())); } catch {}
    setHidden(true);
  }
  async function install() {
    if (!android) return;
    await android.prompt();
    const { outcome } = await android.userChoice;
    if (outcome === "accepted") setHidden(true);
    setAndroid(null);
  }

  return (
    <section className="card flex items-start gap-4 p-4 anim-rise md:hidden">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/icon-192.png" alt="" width={44} height={44} className="shrink-0 border-4 border-edge [image-rendering:pixelated]" />
      <div className="min-w-0 flex-1">
        <p className="pixel text-[10px] uppercase leading-relaxed text-pitch"><T>{"Get the app"}</T></p>
        {android ? (
          <p className="mt-1 text-sm text-muted"><T>{"Add RABONA to your home screen. It opens full-screen, like an app."}</T></p>
        ) : (
          <p className="mt-1 text-sm text-muted">
            <T>{"Tap"}</T> <b className="text-chalk"><T>{"Share"}</T></b> <ShareIcon /> <T>{"then"}</T> <b className="text-chalk"><T>{"Add to Home Screen"}</T></b> <T>{"to play RABONA full-screen, like an app."}</T>
          </p>
        )}
        <div className="mt-3 flex gap-2">
          {android && <button className="btn-primary !px-3 !py-2 !text-[10px]" onClick={install}><T>{"Install"}</T></button>}
          <button className="btn-ghost !px-3 !py-2 !text-[10px]" onClick={dismiss}><T>{"Not now"}</T></button>
        </div>
      </div>
    </section>
  );
}

function ShareIcon() {
  return (
    <svg width="14" height="16" viewBox="0 0 14 16" className="inline-block -translate-y-px align-middle" aria-label="Share icon" fill="none" stroke="currentColor" strokeWidth="1.6">
      <path d="M7 1v9M3.5 4.5 7 1l3.5 3.5M4 7H1.5v7.5h11V7H10" />
    </svg>
  );
}
