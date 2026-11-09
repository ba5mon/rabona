import { TIER_BY_ID, type RarityId } from "@/lib/shared";
import { T } from "@/components/T";

export function RarityChip({ rarity, small = false }: { rarity: RarityId | null; small?: boolean }) {
  if (!rarity) {
    return (
      <span className={`chip ${small ? "!text-[.62rem] !px-2 !py-0.5" : ""}`} style={{ color: "var(--danger)", borderColor: "rgba(255,90,82,.35)" }}>
        <T>{"✕ Miss"}</T>
      </span>
    );
  }
  const t = TIER_BY_ID[rarity];
  return (
    <span
      className={`chip ${small ? "!text-[.62rem] !px-2 !py-0.5" : ""}`}
      style={{ color: t.color, borderColor: `${t.color}55`, background: `${t.color}12` }}
    >
      <span className="inline-block size-1.5 rounded-full" style={{ background: t.color }} />
      <T>{t.label}</T>
    </span>
  );
}

/** One square per question, coloured by rarity — the shape used in shareable results too. */
export function RarityStrip({ items, size = 14 }: { items: (RarityId | null | "pending" | "wrong")[]; size?: number }) {
  return (
    <div className="flex gap-1.5">
      {items.map((r, i) => {
        const color = r === "pending" ? "rgba(255,255,255,.08)" : !r || r === "wrong" ? "rgba(255,90,82,.55)" : TIER_BY_ID[r].color;
        return <span key={i} className="rounded-[4px] transition-colors" style={{ width: size, height: size, background: color }} />;
      })}
    </div>
  );
}
