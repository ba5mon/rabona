import * as Sentry from "@sentry/nextjs";

/**
 * Error tracking (Sentry), off until NEXT_PUBLIC_SENTRY_DSN is set. Sends crash reports only: no
 * performance tracing, no IP addresses or cookies (sendDefaultPii stays off).
 */
export function register() {
  const dsn = process.env.NEXT_PUBLIC_SENTRY_DSN;
  if (!dsn) return;
  Sentry.init({ dsn, tracesSampleRate: 0, sendDefaultPii: false, environment: process.env.NODE_ENV });
}

export const onRequestError = Sentry.captureRequestError;
