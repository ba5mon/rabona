import { handle, playerId } from "@/server/http";
import { GameError } from "@/server/service";
import { createTeam, friendly, managerAccess, managerLeague, managerMatch, managerMe, market, saveTeam } from "@/server/manager";

export const dynamic = "force-dynamic";
/**
 * RABONA Manager (src/server/manager). GET: whether it's open; ?me=1 your team, league and fixtures; ?market=1 the
 * footballers; ?league=<id>[&md=] a table and a matchday; ?match=<league>&md=&i= a match report.
 * POST { action: "create", name } | { action: "save", name?, formation?, tactic?, squad? } | { action: "friendly" }.
 */
export const GET = (req: Request) =>
  handle(async () => {
    const q = new URL(req.url).searchParams;
    if (q.get("me")) return managerMe(await playerId());
    if (q.get("market")) return market();
    if (q.get("league")) return managerLeague(await playerId(), q.get("league"), q.get("md"));
    if (q.get("match")) return managerMatch(await playerId(), q.get("match"), Number(q.get("md")), Number(q.get("i")));
    return managerAccess();
  });
export const POST = (req: Request) =>
  handle(async () => {
    const body = (await req.json().catch(() => ({}))) as { action?: string; name?: unknown; formation?: unknown; tactic?: unknown; squad?: unknown };
    const pid = await playerId();
    if (body.action === "create") return createTeam(pid, body.name);
    if (body.action === "save") return saveTeam(pid, body);
    if (body.action === "friendly") return friendly(pid);
    throw new GameError(400, "Unknown action.");
  });
