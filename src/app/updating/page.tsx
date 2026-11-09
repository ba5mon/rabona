import type { Metadata } from "next";
import { LogoMark } from "@/components/Logo";
import { T } from "@/components/T";
import { PixelIcon } from "@/components/PixelIcon";

export const metadata: Metadata = {
  title: "RABONA · Updating",
  description: "RABONA is getting an update. Back very soon.",
  robots: { index: false },
};

/** Shown to everyone while the site is closed for an update (UPDATING, see src/lib/gate.ts). */
export default function Updating() {
  return (
    <div className="flex min-h-dvh flex-col items-center px-4 pt-[max(3rem,env(safe-area-inset-top))] pb-8 text-center">
      <div className="flex flex-1 flex-col items-center justify-center">
        <p className="pixel inline-block border-4 border-[#07051a] bg-cyan px-3 py-2 text-[10px] uppercase text-[#07051a] anim-rise"><T>{"Half-time"}</T></p>
        <div className="mt-8 anim-pop motion-safe:[animation-delay:.1s]"><LogoMark size={120} /></div>
        <h1 className="pixel mt-8 text-3xl uppercase leading-[1.35] text-gold sm:text-5xl"
          style={{ textShadow: "4px 4px 0 #07051a, 7px 7px 0 #c98f1a" }}>
          <T>{"We're updating"}</T>
        </h1>
        <div className="mt-9 flex gap-4 sm:gap-6">
          {["trophy", "bag", "globe"].map((icon, i) => (
            <div key={i} className="card grid size-20 place-items-center text-gold sm:size-24"
              style={{ animation: `bob 1.2s steps(2) ${i * 0.2}s infinite` }}><PixelIcon name={icon} size={36} /></div>
          ))}
        </div>
        <p className="mt-9 max-w-sm text-lg text-muted">
          <T>{"RABONA is getting a big update: trophies, a store, achievements and new languages."}</T>{" "}
          <b className="text-chalk"><T>{"Back very soon!"}</T></b>
        </p>
        <p className="mt-3 max-w-sm text-sm text-dim"><T>{"Your games, points and streak are safe."}</T></p>
        <p className="pixel mt-6 text-[10px] uppercase text-pitch [animation:blink_1s_steps(1)_infinite]"><T>{"Second half starting soon…"}</T></p>
      </div>
    </div>
  );
}
