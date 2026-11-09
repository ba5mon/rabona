import { KitAvatar } from "./KitAvatar";
import { BACKGROUNDS, FRAMES, NAME_COLORS, type Look, FLAIR_COLORS } from "@/lib/store-items";
import { PixelIcon } from "@/components/PixelIcon";

/** The kit avatar dressed in the player's store look: a background tile behind it and a frame around it. */
export function PlayerAvatar({ avatar, look, size = 34 }: { avatar: string; look?: Look; size?: number }) {
  if (!look?.bg && !look?.frame) return <KitAvatar avatar={avatar} size={size} />;
  const pad = Math.max(2, Math.round(size / 10));
  return (
    <span className="relative inline-grid shrink-0 place-items-center"
      style={{
        width: size + pad * 2, height: size + pad * 2,
        background: look.bg ? BACKGROUNDS[look.bg] : "transparent",
        boxShadow: look.frame ? `0 0 0 ${Math.max(2, Math.round(size / 14))}px ${FRAMES[look.frame]}, 0 0 0 ${Math.max(3, Math.round(size / 10))}px #07051a` : undefined,
      }}>
      <KitAvatar avatar={avatar} size={size} />
    </span>
  );
}

/** A player's name in their store name colour (rainbow is a gradient) with their flair after it. */
export function PlayerName({ name, look, className = "" }: { name: string; look?: Look; className?: string }) {
  const color = look?.name ? NAME_COLORS[look.name] : undefined;
  const gradient = color?.startsWith("linear-gradient");
  return (
    <span className={`truncate ${className}`}>
      <span style={color ? (gradient ? { backgroundImage: color, WebkitBackgroundClip: "text", backgroundClip: "text", color: "transparent" } : { color }) : undefined}>{name}</span>
      {look?.flair && <span className="ms-1" style={{ color: FLAIR_COLORS[look.flair] }}><PixelIcon name={look.flair} size={12} /></span>}
    </span>
  );
}
