import { NextResponse } from "next/server";
import { PERSISTENT_STORAGE, STORAGE, storageWritable } from "@/server/store";

export const dynamic = "force-dynamic";

/** Health check for the host: 200 when the app is up and its storage (database or data folder) is writable. */
export async function GET() {
  const writable = await storageWritable();
  return NextResponse.json(
    { ok: writable, storage: STORAGE, persistentStorage: PERSISTENT_STORAGE },
    { status: writable ? 200 : 503, headers: { "Cache-Control": "no-store" } },
  );
}
