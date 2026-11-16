"use client";
import { T } from "@/components/T";

/**
 * The in-game keyboard (phones): keys drawn in the game's own style under the question, so the phone's keyboard never
 * opens and covers the pitch and the shot clock. Letters, digits (years) and the few marks answers use ("9.15",
 * "Saint-Étienne", "O'Neill"); accents don't matter to the answer check. "Phone keyboard" switches to the phone's own
 * one, for anyone who'd rather type in another alphabet.
 */
const ROWS = ["1234567890", "QWERTYUIOP", "ASDFGHJKL", "ZXCVBNM"];

export function GameKeyboard({ onKey, onBack, onSubmit, canSubmit, disabled, onPhoneKeyboard }: {
  onKey: (k: string) => void; onBack: () => void; onSubmit: () => void; canSubmit: boolean; disabled: boolean;
  onPhoneKeyboard: () => void;
}) {
  // pointerdown, not click: keys answer at once and the page doesn't steal focus or zoom on a double tap
  const press = (f: () => void) => (e: React.PointerEvent) => { e.preventDefault(); if (!disabled) { navigator.vibrate?.(8); f(); } };
  const key = "game-key pixel flex h-[38px] min-w-0 flex-1 items-center justify-center text-[11px] uppercase select-none";
  return (
    <div className="game-kb mt-2.5 grid gap-1.5" dir="ltr" aria-hidden={disabled}>
      {ROWS.map((row, r) => (
        <div key={row} className={`flex gap-1 ${r === 2 ? "px-[5%]" : ""}`}>
          {r === 3 && <button type="button" className={`${key} !flex-[1.4] !text-[9px]`} onPointerDown={press(() => onKey("'"))}>{"'"}</button>}
          {[...row].map((c) => (
            <button key={c} type="button" className={`${key} ${/\d/.test(c) ? "game-key-num" : ""}`} onPointerDown={press(() => onKey(c.toLowerCase()))}>{c}</button>
          ))}
          {r === 3 && (
            <button type="button" className={`${key} !flex-[1.6]`} aria-label="Delete" onPointerDown={press(onBack)}>
              <svg viewBox="0 0 9 7" width="22" height="17" shapeRendering="crispEdges" aria-hidden>
                <path fill="currentColor" d="M3 0h6v7H3zM2 1h1v5H2zM1 2h1v3H1zM0 3h1v1H0z" />
                <path fill="#1a1442" d="M4 2h1v1H4zM5 3h1v1H5zM6 4h1v1H6zM6 2h1v1H6zM4 4h1v1H4z" />
              </svg>
            </button>
          )}
        </div>
      ))}
      <div className="flex gap-1">
        <button type="button" className={`${key} !flex-[1.3] !text-[7px] leading-tight`} onPointerDown={press(onPhoneKeyboard)}><T>{"Phone keyboard"}</T></button>
        <button type="button" className={`${key} !flex-[0.7]`} onPointerDown={press(() => onKey("-"))}>-</button>
        <button type="button" className={`${key} !flex-[3] !text-[8px]`} onPointerDown={press(() => onKey(" "))}><T>{"Space"}</T></button>
        <button type="button" className={`${key} !flex-[0.7]`} onPointerDown={press(() => onKey("."))}>.</button>
        <button type="button" className={`${key} game-key-go !flex-[2] !text-[9px]`} disabled={!canSubmit}
          onPointerDown={(e) => { e.preventDefault(); if (canSubmit && !disabled) onSubmit(); }}><T>{"Dribble"}</T></button>
      </div>
    </div>
  );
}
