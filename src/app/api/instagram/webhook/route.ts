import { NextResponse } from "next/server";
import { handleDelivery, IG_ENABLED, validSignature, VERIFY_TOKEN } from "@/server/instagram";

export const dynamic = "force-dynamic";

/** Meta's one-time webhook check: echo hub.challenge when the verify token matches IG_VERIFY_TOKEN. */
export function GET(req: Request) {
  const p = new URL(req.url).searchParams;
  if (IG_ENABLED && p.get("hub.mode") === "subscribe" && p.get("hub.verify_token") === VERIFY_TOKEN) {
    return new NextResponse(p.get("hub.challenge") ?? "", { status: 200, headers: { "Content-Type": "text/plain" } });
  }
  return new NextResponse("Forbidden", { status: 403 });
}

/** New comments. Signed by Meta (X-Hub-Signature-256); answered quickly, replies are sent in the background. */
export async function POST(req: Request) {
  const raw = await req.text();
  if (!IG_ENABLED || !validSignature(raw, req.headers.get("x-hub-signature-256"))) return new NextResponse("Bad signature", { status: 401 });
  let body: unknown;
  try { body = JSON.parse(raw); } catch { return new NextResponse("Bad JSON", { status: 400 }); }
  try {
    await handleDelivery(body);
  } catch (e) {
    console.error("[rabona] instagram webhook:", e);
  }
  return NextResponse.json({ ok: true });
}
