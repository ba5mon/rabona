import { shirtPixels } from "@/lib/pixel";

/** Player avatar: a 16×16 pixel-art shirt in the player's kit colours, pattern and squad number. */
export function KitAvatar({ avatar, size = 40 }: { avatar: string; size?: number }) {
  const px = shirtPixels(avatar);
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" shapeRendering="crispEdges" role="img" aria-label="Kit avatar">
      {px.flatMap((row, y) => row.map((c, x) => (c ? <rect key={`${x}-${y}`} x={x} y={y} width="1" height="1" fill={c} /> : null)))}
    </svg>
  );
}
