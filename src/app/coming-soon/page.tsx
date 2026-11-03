import type { Metadata } from "next";
import { LogoMark } from "@/components/Logo";

export const metadata: Metadata = {
  title: "RABONA · Coming soon",
  description: "Something new for football fans. Coming soon.",
  robots: { index: false },
  // Keeps the teaser a mystery in link previews (the card is opengraph-image.png next to this file).
  openGraph: { type: "website", siteName: "RABONA", title: "RABONA · Coming soon", description: "Football fans only. Can you guess what it is?" },
  twitter: { card: "summary_large_image", title: "RABONA · Coming soon", description: "Football fans only. Can you guess what it is?" },
};

/** Pre-launch teaser shown to everyone while COMING_SOON is on (see src/lib/gate.ts). Mirrors the Instagram teaser. */
export default function ComingSoon() {
  return (
    <div className="flex min-h-dvh flex-col items-center px-4 pt-[max(3rem,env(safe-area-inset-top))] pb-8 text-center">
      <div className="flex flex-1 flex-col items-center justify-center">
        <p className="pixel inline-block border-4 border-[#07051a] bg-pink px-3 py-2 text-[10px] uppercase text-[#07051a] anim-rise">Top secret</p>
        <div className="mt-8 anim-pop motion-safe:[animation-delay:.1s]"><LogoMark size={120} /></div>
        <h1 className="pixel mt-8 text-4xl uppercase leading-[1.35] text-gold sm:text-5xl"
          style={{ textShadow: "4px 4px 0 #07051a, 7px 7px 0 #c98f1a" }}>
          Coming<br />soon
        </h1>
        <div className="mt-9 flex gap-4 sm:gap-6">
          {[0, 1, 2].map((i) => (
            <div key={i} className="card grid size-20 place-items-center sm:size-24"
              style={{ animation: `bob 1.2s steps(2) ${i * 0.2}s infinite` }}>
              <span className="pixel text-3xl text-gold sm:text-4xl" style={{ textShadow: "3px 3px 0 #07051a" }}>?</span>
            </div>
          ))}
        </div>
        <p className="mt-9 max-w-sm text-lg text-muted">
          Football fans only. <b className="text-chalk">Can you guess what it is?</b>
        </p>
        <p className="pixel mt-6 text-[10px] uppercase text-pitch [animation:blink_1s_steps(1)_infinite]">Press start soon…</p>
      </div>
    </div>
  );
}
