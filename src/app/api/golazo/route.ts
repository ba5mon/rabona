import { handle } from "@/server/http";
import { golazoAccess } from "@/server/golazo";

export const dynamic = "force-dynamic";
/** Whether DAILY GOLAZO is open to players, and whether you're an admin (admins can play it while it's locked). */
export const GET = () => handle(() => golazoAccess());
