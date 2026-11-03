import * as Sentry from "@sentry/nextjs";

// Browser-side crash reports, same settings as src/instrumentation.ts. Off until NEXT_PUBLIC_SENTRY_DSN is set.
const dsn = process.env.NEXT_PUBLIC_SENTRY_DSN;
if (dsn) Sentry.init({ dsn, tracesSampleRate: 0, sendDefaultPii: false, environment: process.env.NODE_ENV });

export const onRouterTransitionStart = Sentry.captureRouterTransitionStart;
