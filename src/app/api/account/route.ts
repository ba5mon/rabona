import { auth, DEV_LOGIN_ENABLED, GOOGLE_ENABLED } from "@/auth";
import type { AccountInfo } from "@/lib/shared";
import { FOUNDER_ENABLED, foundersLeft, isActive, PADDLE_ENABLED, TEST_BILLING, YEARLY_ENABLED } from "@/server/billing";
import { voucherActive } from "@/server/access";
import { handle, playerId } from "@/server/http";
import { needsName } from "@/server/service";
import { read } from "@/server/store";
import { refFromCookie, tagPlayer } from "@/server/partners";

export const dynamic = "force-dynamic";
export const GET = () =>
  handle(async (): Promise<AccountInfo> => {
    const session = await auth();
    const p = session?.playerId ? await read((db) => db.players[session.playerId!]) : undefined;
    const s = p?.subscription;
    // Guests too: the player behind the session or the rb_pid cookie.
    const id = session?.playerId ?? (await playerId().catch(() => null));
    const me = id ? await read((db) => db.players[id]) : undefined;
    // Came through a partner's link (?ref=): remember the partner on this player (the first one only).
    await tagPlayer(id, await refFromCookie()).catch(() => {});
    return {
      signedIn: !!p?.account,
      player: id ? { name: me?.name ?? "", needsName: needsName(me) } : null,
      name: p?.account?.name ?? null,
      email: p?.account?.email ?? null,
      image: p?.account?.image ?? null,
      provider: p?.account?.provider ?? null,
      subscription: s
        ? { active: isActive(s), status: s.status, renewsAt: s.currentPeriodEnd ? new Date(s.currentPeriodEnd).toISOString() : null, cancelAtPeriodEnd: s.cancelAtPeriodEnd, test: s.test, paymentFailed: !!s.paymentFailedAt, plan: s.plan ?? "monthly" }
        : null,
      voucherUntil: p && voucherActive(p.voucher) ? new Date(p.voucher!.until).toISOString() : null,
      providers: { google: GOOGLE_ENABLED, dev: DEV_LOGIN_ENABLED },
      billing: {
        paddle: PADDLE_ENABLED, test: TEST_BILLING, yearly: YEARLY_ENABLED || TEST_BILLING,
        founder: { enabled: FOUNDER_ENABLED, left: FOUNDER_ENABLED ? await foundersLeft() : 0 },
      },
      lifetime: !!p?.lifetime,
    };
  });
