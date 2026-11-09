"use client";
import type { AwardKind } from "@/lib/shared";
import { useT } from "@/components/I18n";

export const AWARD_NAMES: Record<AwardKind, string> = {
  week: "Player of the Week",
  month: "Player of the Month",
  year: "Player of the Year",
};
const SHORT: Record<AwardKind, string> = { week: "POTW", month: "POTM", year: "POTY" };
// Bronze-ish for the week, silver for the month, gold for the year.
const COLORS: Record<AwardKind, string> = {
  week: "bg-[#ff9f1c] shadow-[2px_2px_0_#b86a00]",
  month: "bg-[#d9e2f2] shadow-[2px_2px_0_#8a96ab]",
  year: "bg-gold shadow-[2px_2px_0_#c98f1a]",
};

/** Pixel trophy tag shown next to the current holder's name until the next winner. */
export function TrophyBadge({ kind, className = "" }: { kind: AwardKind; className?: string }) {
  const tr = useT();
  return (
    <span title={tr("{award} · current holder", { award: tr(AWARD_NAMES[kind]) })}
      className={`pixel inline-flex shrink-0 items-center gap-1 border-2 border-edge px-1 py-px align-middle text-[7px] leading-none text-edge ${COLORS[kind]} ${className}`}>
      <svg width="7" height="7" viewBox="0 0 7 7" shapeRendering="crispEdges" aria-hidden fill="currentColor">
        <rect x="0" y="0" width="7" height="1" /><rect x="0" y="1" width="1" height="2" /><rect x="6" y="1" width="1" height="2" />
        <rect x="1" y="1" width="5" height="3" /><rect x="3" y="4" width="1" height="2" /><rect x="2" y="6" width="3" height="1" />
      </svg>
      {SHORT[kind]}
    </span>
  );
}

/** All the awards a player holds, biggest first. */
export function TrophyBadges({ holds, className = "" }: { holds?: AwardKind[]; className?: string }) {
  if (!holds?.length) return null;
  const order: AwardKind[] = ["year", "month", "week"];
  return <>{order.filter((k) => holds.includes(k)).map((k) => <TrophyBadge key={k} kind={k} className={className} />)}</>;
}
