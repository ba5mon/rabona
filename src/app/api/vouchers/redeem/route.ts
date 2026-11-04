import { handle, signedInPlayerId } from "@/server/http";
import { redeemVoucher } from "@/server/vouchers";

export const dynamic = "force-dynamic";
/** Body: { code }. Signed-in players only, so the Unlimited time stays with their account. */
export const POST = (req: Request) =>
  handle(async () => redeemVoucher(await signedInPlayerId(), (await req.json().catch(() => ({})))?.code));
