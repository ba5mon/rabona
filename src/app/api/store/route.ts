import { handle, playerId } from "@/server/http";
import { buy, equip, storeState } from "@/server/shop";

export const dynamic = "force-dynamic";
export const GET = () => handle(async () => storeState(await playerId()));
/** { buy: itemId } or { equip: { slot, id } } (id null takes the item off). */
export const POST = (req: Request) =>
  handle(async () => {
    const body = (await req.json().catch(() => ({}))) as { buy?: unknown; equip?: { slot?: unknown; id?: unknown } };
    const id = await playerId();
    if (body.buy !== undefined) return buy(id, body.buy);
    if (body.equip) return equip(id, body.equip.slot, body.equip.id);
    return storeState(id);
  });
