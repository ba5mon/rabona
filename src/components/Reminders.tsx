"use client";
import { useCallback, useEffect, useState } from "react";
import { api } from "@/lib/api";
import { T } from "@/components/T";
import { useT } from "@/components/I18n";

interface Status { enabled: boolean; publicKey: string; hours: number[]; subscribed: boolean; hour: number }
type Support = "checking" | "ok" | "ios-home-screen" | "unsupported";

const label = (h: number) => new Date(2000, 0, 1, h).toLocaleTimeString(undefined, { hour: "numeric" });

function keyBytes(base64url: string): Uint8Array<ArrayBuffer> {
  const b64 = (base64url + "=".repeat((4 - (base64url.length % 4)) % 4)).replace(/-/g, "+").replace(/_/g, "/");
  const raw = atob(b64);
  const out = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

function detect(): Support {
  const ua = navigator.userAgent;
  const ios = /iPhone|iPad|iPod/.test(ua) || (ua.includes("Macintosh") && navigator.maxTouchPoints > 1);
  const standalone = window.matchMedia("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone;
  if (ios && !standalone) return "ios-home-screen"; // iPhone only allows web push from the home-screen app
  return "serviceWorker" in navigator && "PushManager" in window && "Notification" in window ? "ok" : "unsupported";
}

/**
 * "Daily reminder" switch: one notification a day at the chosen local time, only when today's seven
 * aren't played yet. `compact` is the one-line version for the results screen.
 */
export function Reminders({ compact = false }: { compact?: boolean }) {
  const tr = useT();
  const [support, setSupport] = useState<Support>("checking");
  const [status, setStatus] = useState<Status | null>(null);
  const [sub, setSub] = useState<PushSubscription | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const load = useCallback(async () => {
    const s = detect();
    setSupport(s);
    if (s !== "ok") return;
    try {
      const reg = await navigator.serviceWorker.register("/sw.js");
      const existing = await reg.pushManager.getSubscription();
      setSub(existing);
      const q = existing ? `?endpoint=${encodeURIComponent(existing.endpoint)}` : "";
      setStatus(await api<Status>(`/api/push${q}`));
    } catch {
      setSupport("unsupported");
    }
  }, []);
  useEffect(() => { load(); }, [load]);

  async function turnOn(hour = status?.hour ?? 18) {
    if (!status) return;
    setBusy(true);
    setMsg(null);
    try {
      if ((await Notification.requestPermission()) !== "granted") {
        setMsg({ ok: false, text: "Notifications are blocked. Allow them for RABONA in your browser or phone settings, then try again." });
        return;
      }
      const reg = await navigator.serviceWorker.ready;
      const s = (await reg.pushManager.getSubscription())
        ?? (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(status.publicKey) }));
      const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
      const out = await api<{ hour: number }>("/api/push", { method: "POST", json: { subscription: s.toJSON(), timeZone, hour } });
      setSub(s);
      setStatus({ ...status, subscribed: true, hour: out.hour });
      setMsg({ ok: true, text: tr("Done. We'll remind you around {time} on days you haven't played yet.", { time: label(out.hour) }) });
    } catch (e) {
      setMsg({ ok: false, text: (e as Error).message || "Couldn't turn on reminders." });
    } finally {
      setBusy(false);
    }
  }

  async function turnOff() {
    if (!status) return;
    setBusy(true);
    setMsg(null);
    try {
      const endpoint = sub?.endpoint;
      await sub?.unsubscribe();
      if (endpoint) await api("/api/push", { method: "DELETE", json: { endpoint } });
      setSub(null);
      setStatus({ ...status, subscribed: false });
      setMsg({ ok: true, text: "Reminders are off on this device." });
    } catch (e) {
      setMsg({ ok: false, text: (e as Error).message });
    } finally {
      setBusy(false);
    }
  }

  async function test() {
    setBusy(true);
    setMsg(null);
    try {
      await api("/api/push/test", { method: "POST" });
      setMsg({ ok: true, text: "Test sent. It should arrive in a few seconds." });
    } catch (e) {
      setMsg({ ok: false, text: (e as Error).message });
    } finally {
      setBusy(false);
    }
  }

  if (support === "checking" || support === "unsupported") return null;
  if (status && !status.enabled) return null; // not configured on the server yet
  const on = !!status?.subscribed;

  if (compact) {
    if (support !== "ok" || on || !status) return null;
    return (
      <div className="card flex flex-wrap items-center justify-between gap-3 p-4">
        <p className="text-sm text-muted"><b className="text-chalk"><T>{"Don't lose your streak."}</T></b> <T>{"Get a reminder when tomorrow's seven go live."}</T></p>
        <button className="btn-primary !px-3 !py-2 !text-[10px]" onClick={() => turnOn()} disabled={busy}>{busy ? "…" : <T>{"Remind me"}</T>}</button>
        {msg && <p className={`w-full text-sm ${msg.ok ? "text-pitch" : "text-danger"}`}><T>{msg.text}</T></p>}
      </div>
    );
  }

  return (
    <section className="card p-5">
      <p className="text-xs font-bold uppercase tracking-[.2em] text-muted"><T>{"Daily reminder"}</T></p>
      {support === "ios-home-screen" ? (
        <p className="mt-2 text-sm text-muted">
          <T>{"On iPhone, reminders work from the home-screen app: tap"}</T> <b className="text-chalk"><T>{"Share"}</T></b> <T>{"then"}</T>{" "}
          <b className="text-chalk"><T>{"Add to Home Screen"}</T></b><T>{", open RABONA from there, and turn reminders on here."}</T>
        </p>
      ) : (
        <>
          <p className="mt-2 text-sm text-muted"><T>{"One notification a day, only if you haven't played today's seven yet."}</T></p>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <select className="input-pitch !w-auto !py-2 !text-base" value={status?.hour ?? 18} disabled={busy || !status}
              onChange={(e) => { const h = Number(e.target.value); if (on) turnOn(h); else if (status) setStatus({ ...status, hour: h }); }}
              aria-label="Reminder time">
              {(status?.hours ?? [8, 12, 18, 21]).map((h) => <option key={h} value={h}>{label(h)}</option>)}
            </select>
            {on ? (
              <>
                <button className="btn-ghost !py-2 text-sm" onClick={test} disabled={busy}><T>{"Send a test"}</T></button>
                <button className="btn-ghost !py-2 text-sm" onClick={turnOff} disabled={busy}><T>{"Turn off"}</T></button>
              </>
            ) : (
              <button className="btn-primary !py-2" onClick={() => turnOn()} disabled={busy || !status}>{busy ? "…" : <T>{"Turn on reminders"}</T>}</button>
            )}
          </div>
        </>
      )}
      {msg && <p className={`mt-2 text-sm ${msg.ok ? "text-pitch" : "text-danger"}`}><T>{msg.text}</T></p>}
    </section>
  );
}
