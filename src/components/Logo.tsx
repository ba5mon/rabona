/** RABONA mark: an "R" whose leg hooks behind like the trick itself, with the ball at its tip. */
export function LogoMark({ size = 32 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden>
      <rect width="64" height="64" rx="16" fill="#0b1510" stroke="rgba(47,224,118,.35)" />
      <path d="M20 48V16h13a9 9 0 0 1 2 17.8L44 48" fill="none" stroke="#2fe076" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="47" cy="22" r="5" fill="#f2f7f4" />
    </svg>
  );
}

export function Logo({ compact = false }: { compact?: boolean }) {
  return (
    <span className="inline-flex items-center gap-2.5">
      <LogoMark size={compact ? 28 : 34} />
      <span className="display text-[1.55rem] font-black leading-none tracking-[0.08em]">
        RABONA
      </span>
    </span>
  );
}
