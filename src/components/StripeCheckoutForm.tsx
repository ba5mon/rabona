"use client";
import Script from "next/script";
import { useEffect, useRef, useState } from "react";

// Stripe.js must be loaded from js.stripe.com (never bundled or self-hosted) for PCI compliance.
// The version path matches the server SDK's pinned API version (2026-10-28.endive).
const STRIPE_JS = "https://js.stripe.com/endive/stripe.js";
const PUBLISHABLE_KEY = process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY;

// Appearance configured in Stripe Checkout Studio.
const appearance = {
  theme: "stripe",
  labels: "auto",
  inputs: "spaced",
  variables: {
    borderRadius: "4px",
    colorBackground: "#ffffff",
    colorDanger: "#df1b41",
    colorPrimary: "#0570de",
    colorSuccess: "#00c853",
    colorText: "#30313d",
    fontFamily: "default",
    fontSizeBase: "16px",
    spacingUnit: "4px",
  },
};

type FormConfirmEvent = unknown;
interface CheckoutForm {
  mount(selector: string): void;
  unmount?(): void;
  on(event: "confirm", handler: (event: FormConfirmEvent) => void): void;
}
interface CheckoutFormSdk {
  createForm(options?: { layout?: "expanded" | "compact" }): CheckoutForm;
  loadActions(): Promise<
    | { type: "success"; actions: { confirm(args: { formConfirmEvent: FormConfirmEvent }): Promise<unknown> } }
    | { type: "error"; error: { message: string } }
  >;
}
declare global {
  interface Window {
    Stripe?: (key: string) => { initCheckoutFormSdk(options: { clientSecret: Promise<string> | string; appearance?: object }): CheckoutFormSdk };
  }
}

/** Stripe's embedded checkout form for a Checkout Session created with ui_mode "form". */
export function StripeCheckoutForm({ clientSecret }: { clientSecret: string }) {
  const [loaded, setLoaded] = useState(typeof window !== "undefined" && !!window.Stripe);
  const [error, setError] = useState<string | null>(null);
  const mounted = useRef(false);

  useEffect(() => {
    if (!loaded || mounted.current) return;
    if (!PUBLISHABLE_KEY) {
      setError("NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY is not set.");
      return;
    }
    mounted.current = true;
    // Remember the session so the return page can confirm it even if the URL loses the id.
    try {
      sessionStorage.setItem("rb_checkout_session", clientSecret.split("_secret_")[0]);
    } catch {}
    const stripe = window.Stripe!(PUBLISHABLE_KEY);
    const checkout = stripe.initCheckoutFormSdk({ clientSecret, appearance });
    const form = checkout.createForm({ layout: "expanded" });
    form.mount("#checkout-form");
    checkout.loadActions().then((result) => {
      if (result.type !== "success") {
        setError(result.error.message);
        return;
      }
      form.on("confirm", async (event) => {
        try {
          // On success Stripe redirects to the session's return_url (/unlimited?checkout=success).
          await result.actions.confirm({ formConfirmEvent: event });
        } catch (e) {
          console.error("Payment confirmation error:", e);
          setError("Payment couldn't be confirmed. Please try again.");
        }
      });
    });
  }, [loaded, clientSecret]);

  return (
    <>
      <Script src={STRIPE_JS} strategy="afterInteractive" onLoad={() => setLoaded(true)} onReady={() => setLoaded(true)} />
      <div className="rounded-2xl bg-white p-4 text-left sm:p-6">
        {!loaded && <p className="py-10 text-center text-sm text-gray-500">Loading secure payment form…</p>}
        <div id="checkout-form" />
      </div>
      {error && <p className="mt-3 text-sm text-danger">{error}</p>}
    </>
  );
}
