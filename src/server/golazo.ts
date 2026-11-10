import "server-only";
import { isAdmin } from "./http";

/**
 * DAILY GOLAZO: five questions a run, each right answer beats a defender, then you shoot. It's on the site but locked
 * ("coming soon") for players until its questions are worked out; admins can always play it to test. GOLAZO_OPEN=on
 * on Render opens it to everyone. For now the questions are samples and the day's progress is kept on the
 * device (src/lib/golazo/); nothing is saved on the server.
 */
export const golazoOpen = () => (process.env.GOLAZO_OPEN ?? "").toLowerCase() === "on";

export async function golazoAccess(): Promise<{ open: boolean; admin: boolean }> {
  return { open: golazoOpen(), admin: await isAdmin() };
}
