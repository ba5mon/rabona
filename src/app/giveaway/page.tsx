import type { Metadata } from "next";
import { LegalPage, Section } from "@/components/LegalPage";
import { LEGAL, contactLine } from "@/lib/legal";

export const metadata: Metadata = {
  title: "Jersey Giveaway: Official Rules · RABONA",
  description: "Win an official jersey of your favourite club. How to enter, dates and the full rules.",
};

// The jersey giveaway linked from Instagram ("Full rules: link in bio"). Open to everyone, also while the
// game is behind the Coming Soon page (src/lib/gate.ts). Mirrors rabona-marketing/promo-posts/GIVEAWAY.md.
const CLOSES = Date.parse("2026-11-30T23:59:59Z");
const ADDRESS = process.env.NEXT_PUBLIC_LEGAL_ADDRESS || "";
const PRIZE_MAX = process.env.NEXT_PUBLIC_GIVEAWAY_PRIZE_MAX || ""; // e.g. "USD 120"
const EFFECTIVE = "4 November 2026";

export const dynamic = "force-dynamic";

const STEPS = [
  ["Follow", <>Follow <b className="text-chalk">RABONA</b> and <b className="text-chalk">@ba5mon</b> on Instagram.</>],
  ["Play", <>Either have an active <b className="text-chalk">RABONA Unlimited</b> subscription when the giveaway closes and at the draw, <b className="text-chalk">or enter free</b>: play at least 5 daily games before the giveaway closes (one game a day, so start by 26 November).</>],
  ["Comment", <>Comment your <b className="text-chalk">RABONA username</b> on the giveaway post or reel and <b className="text-chalk">tag 2 friends</b> in the same comment.</>],
  ["Share", <>Share the post to your story. It&apos;s encouraged, but we can&apos;t check stories, so it isn&apos;t required.</>],
] as const;

export default function GiveawayPage() {
  const open = Date.now() <= CLOSES;
  const organiser = LEGAL.name !== "the operator of RABONA" ? LEGAL.name : "The RABONA team";
  return (
    <LegalPage title="Jersey Giveaway · Official Rules" effective={EFFECTIVE}>
      <div className="card p-5">
        <p className="pixel text-[10px] uppercase leading-relaxed text-cyan">{open ? "Open now" : "Closed"} · Ends 30 Nov 2026, 23:59 UTC</p>
        <p className="mt-2 text-lg text-chalk">
          Win an <b className="text-gold">official jersey of your favourite club</b>. Any club, any league: you choose.
        </p>
        <ol className="mt-4 space-y-2">
          {STEPS.map(([k, body], i) => (
            <li key={k} className="flex gap-3">
              <span className="pixel grid size-7 shrink-0 place-items-center border-4 border-edge bg-card-2 text-[10px] text-gold">{i + 1}</span>
              <span className="pt-0.5">{body}</span>
            </li>
          ))}
        </ol>
        <p className="mt-4 text-sm text-pitch">No purchase necessary. Free entries and Unlimited subscribers have exactly the same chance of winning.</p>
        <p className="mt-1 text-sm text-dim">Winner drawn and announced on 1 December 2026.</p>
      </div>

      <div className="card border-danger/40 p-4">
        <p className="pixel text-[10px] uppercase leading-relaxed text-danger">Beware of fake accounts</p>
        <p className="mt-1 text-sm">
          We only contact the winner by DM from our official Instagram account. We will <b className="text-chalk">never</b> ask for a password,
          card details or any payment to claim the prize. If someone else messages you saying you&apos;ve won, it&apos;s a scam: report and block them.
        </p>
      </div>

      <Section title="1. Organiser">
        <p>
          {organiser}{ADDRESS ? `, ${ADDRESS}` : ""} (&quot;we&quot;). Contact: {contactLine()}. This giveaway is not sponsored, endorsed or
          administered by, or associated with, Instagram or Meta.
        </p>
      </Section>

      <Section title="2. Dates">
        <p>Opens when the giveaway post goes live and closes on 30 November 2026 at 23:59 UTC. Entries after that don&apos;t count.</p>
      </Section>

      <Section title="3. Who can enter">
        <p>
          Anyone aged 18 or over (or the age of majority where they live) who lives where this giveaway is legal. Void where
          prohibited. Our staff and their families can&apos;t enter.
        </p>
      </Section>

      <Section title="4. How to enter">
        <p>
          Follow our Instagram account and @ba5mon. Then either have an active RABONA Unlimited subscription when the giveaway closes
          and when the winner is drawn, or enter free by playing at least 5 daily games on RABONA between the giveaway post going live
          and the closing time (each daily game can be played once a day, so this takes at least 5 different days) (playing the daily game is free and needs no subscription, purchase or payment). Comment your RABONA
          username on the giveaway post or reel and tag 2 friends in the same comment. Sharing the post to your story is encouraged,
          but we can&apos;t verify it, so it isn&apos;t required.
        </p>
        <p>
          <b className="text-chalk">No purchase necessary.</b> Free entries and entries from Unlimited subscribers are treated exactly the same:
          one entry per person whichever way they enter, with the same chance of winning. Subscribing doesn&apos;t improve your chances.
          Extra comments don&apos;t add entries.
        </p>
      </Section>

      <Section title="5. Choosing the winner">
        <p>
          One winner, picked at random from all valid entries on 1 December 2026. The draw is screen-recorded and shared afterwards.
          We check the conditions above, including that the RABONA username is a real account that either has an active Unlimited
          subscription or played at least 5 daily games during the giveaway. If they don&apos;t hold, we draw again.
        </p>
      </Section>

      <Section title="6. The prize">
        <p>
          One official replica jersey of a men&apos;s or women&apos;s professional club of the winner&apos;s choice, in the winner&apos;s size
          {PRIZE_MAX ? `, up to ${PRIZE_MAX} in value` : ""}, shipped free. No cash alternative. If the chosen jersey isn&apos;t available, we may
          offer one of equal or greater value. Club names and badges belong to their owners; the clubs aren&apos;t involved in this giveaway.
        </p>
      </Section>

      <Section title="7. Contacting the winner">
        <p>
          We announce the winner&apos;s Instagram handle in our story and a post, and send them a DM from our official account only. The
          winner has 7 days to reply with their name, shipping address and size, or we draw a new winner.
        </p>
      </Section>

      <Section title="8. Taxes and customs">
        <p>Any taxes or import duties in the winner&apos;s country are the winner&apos;s responsibility, unless the law says otherwise.</p>
      </Section>

      <Section title="9. Privacy">
        <p>
          We use entrants&apos; details only to run this giveaway and deliver the prize, as described in our{" "}
          <a href="/privacy" className="underline">Privacy Policy</a>. The winner&apos;s shipping details are deleted once the prize has arrived.
        </p>
      </Section>

      <Section title="10. Fair play">
        <p>
          We can disqualify fake accounts, bots, or anyone who tampers with the giveaway, and cancel or change it if something outside our
          control affects it. Questions: {contactLine()}.
        </p>
      </Section>
    </LegalPage>
  );
}
