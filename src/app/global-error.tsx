"use client";
import * as Sentry from "@sentry/nextjs";
import { useEffect } from "react";

/** Last-resort screen when the whole app crashes; the error goes to Sentry (when it's set up). */
export default function GlobalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    Sentry.captureException(error);
  }, [error]);
  return (
    <html lang="en">
      <body style={{ margin: 0, minHeight: "100dvh", display: "grid", placeItems: "center", background: "#120e2e", color: "#fff6e3", fontFamily: "monospace", textAlign: "center", padding: 24 }}>
        <div>
          <p style={{ color: "#ff4d6d", letterSpacing: 2 }}>FOUL! SOMETHING BROKE.</p>
          <p style={{ color: "#b8b0e8", marginTop: 12 }}>We&apos;ve been notified. Try again in a moment.</p>
          <button onClick={reset} style={{ marginTop: 20, padding: "10px 16px", background: "#7cf03d", color: "#07051a", border: "4px solid #07051a", fontFamily: "inherit", cursor: "pointer" }}>
            Try again
          </button>
        </div>
      </body>
    </html>
  );
}
