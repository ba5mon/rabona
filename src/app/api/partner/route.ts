import { handle, playerId, publicOrigin } from "@/server/http";
import { countClick, partnerPage } from "@/server/partners";

export const dynamic = "force-dynamic";
/** A partner's own stats: ?id=cfcdr&key=… (the key is PARTNER_KEY_<ID> on Render). */
export const GET = (req: Request) =>
  handle(async () => {
    const q = new URL(req.url).searchParams;
    return partnerPage(q.get("id"), q.get("key"), publicOrigin(req));
  });
/** A visit through a partner's link: { ref }. Sent by the page itself, so link previews don't count. */
export const POST = (req: Request) =>
  handle(async () => {
    const body = (await req.json().catch(() => ({}))) as { ref?: unknown };
    return countClick(body.ref, await playerId().catch(() => req.headers.get("x-forwarded-for") ?? "anon"));
  });
