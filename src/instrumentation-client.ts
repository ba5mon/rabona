import * as Sentry from "@sentry/nextjs";

// Browser-side crash reports, same settings as src/instrumentation.ts. Off until NEXT_PUBLIC_SENTRY_DSN is set.
const dsn = process.env.NEXT_PUBLIC_SENTRY_DSN;
if (dsn) Sentry.init({
  dsn, tracesSampleRate: 0, sendDefaultPii: false, environment: process.env.NODE_ENV,
  // Not RABONA's code, and nothing to fix on our side: scripts in-app browsers (Instagram, Facebook) inject, Next's
  // page prefetches cut off when the player moves on or the phone sleeps, and a third-party script rejecting with
  // nothing (no stack, no source).
  ignoreErrors: [
    /window\.webkit\.messageHandlers/,
    /^Connection closed\.?$/,
    /signal is aborted without reason/,
    /Non-Error promise rejection captured with value: undefined/,
    /Failed to connect to MetaMask/,          // crypto-wallet extensions
    /runtime\.sendMessage/,                   // other browser extensions
    /zaloJSV2/,                               // Zalo's in-app browser
    /^Load failed$/,                          // Safari's name for a dropped connection
  ],
  // errors thrown inside browser extensions' own scripts
  denyUrls: [/^chrome-extension:\/\//, /^moz-extension:\/\//, /^safari-(web-)?extension:\/\//],
});

// Chrome's and Edge's "Translate this page" swap the page's text for <font> tags React doesn't know about; React then
// crashes on its next update with "Failed to execute 'removeChild' on 'Node'" (Sentry RABONA-E, mostly players whose
// language RABONA doesn't offer yet). The usual fix, suggested by the React team (facebook/react#11538): skip a
// remove or insert whose node has been moved, instead of throwing, so translated pages keep working.
if (typeof Node === "function" && Node.prototype) {
  const removeChild = Node.prototype.removeChild;
  Node.prototype.removeChild = function <T extends Node>(this: Node, child: T): T {
    if (child.parentNode !== this) return child;
    return removeChild.call(this, child) as T;
  };
  const insertBefore = Node.prototype.insertBefore;
  Node.prototype.insertBefore = function <T extends Node>(this: Node, node: T, ref: Node | null): T {
    if (ref && ref.parentNode !== this) return node;
    return insertBefore.call(this, node, ref) as T;
  };
}

export const onRouterTransitionStart = Sentry.captureRouterTransitionStart;
