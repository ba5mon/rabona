import type { CheckoutPlan } from "@/lib/shared";
import { createCheckout } from "@/server/billing";
import { handle, publicOrigin, signedInPlayerId } from "@/server/http";

export const dynamic = "force-dynamic";
export const POST = (req: Request) =>
  handle(async () => {
    const body = await req.json().catch(() => ({}));
    const plan: CheckoutPlan = body?.plan === "yearly" ? "yearly" : body?.plan === "lifetime" ? "lifetime" : "monthly";
    return createCheckout(await signedInPlayerId(), publicOrigin(req), plan);
  });
