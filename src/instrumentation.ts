import * as Sentry from "@sentry/nextjs";

const REMINDER_EVERY_MS = 5 * 60_000;

/**
 * Runs once when the server starts.
 * - Error tracking (Sentry), off until NEXT_PUBLIC_SENTRY_DSN is set. Sends crash reports only: no
 *   performance tracing, no IP addresses or cookies (sendDefaultPii stays off).
 * - Daily reminders: every 5 minutes, send the Web Push reminders that are due (src/server/push.ts).
 *   The app runs as a single always-on instance, so an in-process timer is enough.
 */
export async function register() {
  const dsn = process.env.NEXT_PUBLIC_SENTRY_DSN;
  if (dsn) Sentry.init({ dsn, tracesSampleRate: 0, sendDefaultPii: false, environment: process.env.NODE_ENV });

  if (process.env.NEXT_RUNTIME === "nodejs" && process.env.VAPID_PRIVATE_KEY) {
    const { sendDueReminders } = await import("./server/push");
    const tick = () => sendDueReminders().catch((e) => { console.error("[rabona] reminders:", e); Sentry.captureException(e); });
    setTimeout(tick, 30_000);
    setInterval(tick, REMINDER_EVERY_MS).unref();
  }
  // Instagram auto-replies: keep the long-lived access token fresh (it expires after 60 days unused).
  if (process.env.NEXT_RUNTIME === "nodejs" && process.env.IG_ACCESS_TOKEN) {
    const { refreshTokenIfDue } = await import("./server/instagram");
    const refresh = () => refreshTokenIfDue().catch((e) => console.error("[rabona] instagram token:", e));
    setTimeout(refresh, 60_000);
    setInterval(refresh, 12 * 3600_000).unref();
  }
}

export const onRequestError = Sentry.captureRequestError;
