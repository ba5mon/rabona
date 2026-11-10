import "server-only";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { isAdmin } from "./http";

/**
 * DAILY GOLAZO: five questions a run, each right answer beats a defender, then you shoot. It's on the site but locked
 * ("coming soon") for players until its questions are worked out; admins can always play it to test. GOLAZO_OPEN=on
 * on Render opens it to everyone. For now the game is the prototype page (src/games/golazo/game.html, sample
 * questions, progress kept on the device); nothing is saved on the server.
 */
export const golazoOpen = () => (process.env.GOLAZO_OPEN ?? "").toLowerCase() === "on";

export async function golazoAccess(): Promise<{ open: boolean; admin: boolean }> {
  return { open: golazoOpen(), admin: await isAdmin() };
}

let page: Promise<string> | null = null;
/** The game page, read once from the repo (the site runs with `next start` from the repo, so the file is there). */
export function golazoPage(): Promise<string> {
  page ??= readFile(path.join(process.cwd(), "src/games/golazo/game.html"), "utf8").catch((e) => { page = null; throw e; });
  return page;
}
