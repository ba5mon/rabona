import { CATEGORY_LABELS, type Category } from "@/lib/shared";
import { handle, signedInPlayerId } from "@/server/http";
import { unlimitedNext } from "@/server/unlimited";

export const dynamic = "force-dynamic";
export const POST = (req: Request) =>
  handle(async () => {
    const c = (await req.json().catch(() => ({})))?.category;
    const category = typeof c === "string" && c in CATEGORY_LABELS ? (c as Category) : null;
    return unlimitedNext(await signedInPlayerId(), category);
  });
