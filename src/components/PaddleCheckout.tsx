"use client";
import { initializePaddle, type Paddle, type PaddleEventData } from "@paddle/paddle-js";

const TOKEN = process.env.NEXT_PUBLIC_PADDLE_CLIENT_TOKEN ?? "";

let instance: Promise<Paddle | undefined> | null = null;
let onEvent: ((e: PaddleEventData) => void) | null = null;

/** Paddle.js, loaded once from Paddle's CDN. Client-side tokens start with test_ (sandbox) or live_. */
function paddle(): Promise<Paddle | undefined> {
  instance ??= initializePaddle({
    token: TOKEN,
    environment: TOKEN.startsWith("test_") ? "sandbox" : "production",
    eventCallback: (e) => onEvent?.(e),
  });
  return instance;
}

export const PADDLE_CONFIGURED = !!TOKEN;

/**
 * Opens Paddle's overlay checkout for the price the server chose. Resolves with the transaction id when the
 * payment completes, or null if the player closes the checkout without paying.
 */
export async function openPaddleCheckout(opts: { priceId: string; email: string | null; customData: Record<string, string>; discountCode?: string }): Promise<string | null> {
  if (!TOKEN) throw new Error("NEXT_PUBLIC_PADDLE_CLIENT_TOKEN is not set.");
  const p = await paddle();
  if (!p) throw new Error("Couldn't load the secure checkout. Check your connection and try again.");
  return new Promise((resolve) => {
    let paidTxn: string | null = null;
    onEvent = (e) => {
      if (e.name === "checkout.completed") {
        paidTxn = e.data?.transaction_id ?? null;
        // Leave Paddle's success screen up briefly, then return to the game.
        setTimeout(() => p.Checkout.close(), 1500);
      }
      if (e.name === "checkout.closed") {
        onEvent = null;
        resolve(paidTxn);
      }
    };
    p.Checkout.open({
      items: [{ priceId: opts.priceId, quantity: 1 }],
      ...(opts.email ? { customer: { email: opts.email } } : {}),
      customData: opts.customData,
      // a partner's link (src/lib/partners.ts): their discount is already applied
      ...(opts.discountCode ? { discountCode: opts.discountCode } : {}),
      settings: { displayMode: "overlay", theme: "dark", allowLogout: false },
    });
  });
}
