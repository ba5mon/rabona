import { promises as fs } from "fs";
import path from "path";
import { NextResponse } from "next/server";
import { DATA_FILE, PERSISTENT_STORAGE } from "@/server/store";

export const dynamic = "force-dynamic";

/** Health check for the host: 200 when the app is up and its data folder is writable. */
export async function GET() {
  let writable = false;
  try {
    await fs.mkdir(path.dirname(DATA_FILE), { recursive: true });
    await fs.access(path.dirname(DATA_FILE), fs.constants.W_OK);
    writable = true;
  } catch {}
  return NextResponse.json(
    { ok: writable, persistentStorage: PERSISTENT_STORAGE },
    { status: writable ? 200 : 503, headers: { "Cache-Control": "no-store" } },
  );
}
