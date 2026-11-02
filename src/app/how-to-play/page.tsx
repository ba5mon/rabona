import Link from "next/link";
import { RarityChip } from "@/components/Rarity";
import { RARITY_TIERS } from "@/lib/shared";

export const metadata = { title: "How to play · RABONA" };

const STEPS = [
  { n: "01", t: "Same seven for everyone", d: "Every day at 00:00 UTC a new matchday drops: seven football questions, identical for every player in every time zone." },
  { n: "02", t: "25 seconds, one shot", d: "Each question has many correct answers. Type one. The clock starts when the question appears and whatever you've typed is submitted at the whistle." },
  { n: "03", t: "Correct is not enough", d: "Wrong answers score 0. Correct answers score by rarity: the fewer people who gave the same answer, the more it's worth." },
  { n: "04", t: "Climb the tables", d: "Points add up to a daily score out of 700, plus weekly, monthly and all-time tables. Keep a daily streak going." },
];

export default function HowToPlay() {
  return (
    <div className="space-y-10">
      <header>
        <h1 className="pixel text-xl uppercase leading-relaxed text-pitch sm:text-2xl">How to play</h1>
        <p className="mt-3 max-w-2xl text-lg text-muted">RABONA rewards football knowledge that goes deeper than everybody else's. The obvious answer is fine; the forgotten one wins.</p>
      </header>

      <section className="grid gap-4 sm:grid-cols-2">
        {STEPS.map((s) => (
          <div key={s.n} className="card p-6">
            <p className="scoreboard text-sm text-pitch">{s.n}</p>
            <h2 className="pixel mt-1 text-xs uppercase leading-relaxed text-gold">{s.t}</h2>
            <p className="mt-2 text-muted">{s.d}</p>
          </div>
        ))}
      </section>

      <section className="card p-6">
        <h2 className="pixel text-sm uppercase leading-relaxed text-gold">Rarity tiers</h2>
        <p className="mt-2 text-muted">
          Rarity is your answer's share of all valid answers to that question on that day. It comes from real answer
          frequencies and is never assigned at random.
        </p>
        <div className="mt-5 overflow-x-auto">
          <table className="w-full min-w-[28rem] text-left">
            <thead className="text-xs uppercase tracking-[.16em] text-dim">
              <tr><th className="py-2">Tier</th><th>Share of valid answers</th><th className="text-right">Points</th></tr>
            </thead>
            <tbody className="divide-y divide-line">
              {RARITY_TIERS.map((t) => (
                <tr key={t.id}>
                  <td className="py-3"><RarityChip rarity={t.id} /></td>
                  <td className="text-muted">{t.blurb}</td>
                  <td className="scoreboard text-right text-xl font-bold" style={{ color: t.color }}>{t.points}</td>
                </tr>
              ))}
              <tr><td className="py-3"><RarityChip rarity={null} /></td><td className="text-muted">Incorrect, blank or too late</td><td className="scoreboard text-right text-xl font-bold text-danger">0</td></tr>
            </tbody>
          </table>
        </div>
      </section>

      <section className="grid gap-4 md:grid-cols-2">
        <div className="card p-6">
          <h2 className="pixel text-xs uppercase leading-relaxed text-gold">Answer checking</h2>
          <ul className="mt-3 list-disc space-y-1.5 pl-5 text-muted">
            <li>Answers are checked on the server against a curated football database. They're never in your browser.</li>
            <li>Accents, capitals, punctuation and small typos are forgiven: <i>Modric</i> = <i>Luka Modrić</i>.</li>
            <li>Nicknames and short forms work: <i>CR7</i>, <i>Man Utd</i>, <i>PSG</i>, <i>FC Bayern</i>, <i>Chicharito</i>.</li>
            <li>Surnames alone count only if they can't mean two valid answers (two Müllers? Be specific).</li>
            <li>Questions with a time range (e.g. "up to 2025") only accept answers inside it.</li>
          </ul>
        </div>
        <div className="card p-6">
          <h2 className="pixel text-xs uppercase leading-relaxed text-gold">Live scores & the demo crowd</h2>
          <ul className="mt-3 list-disc space-y-1.5 pl-5 text-muted">
            <li>Rarity is live through the day: if more fans give your answer later, it can become less rare. Scores settle at the reset.</li>
            <li>While a matchday has fewer than 100 real players, the pool also includes a <b className="text-gold">simulated baseline</b> of 400 answers per question, drawn from each question's popularity curve, so scoring is meaningful from the first player.</li>
            <li>Simulated answers are labelled in every report, never count as players and never appear on leaderboards.</li>
            <li>Leaving mid-question doesn't pause the clock. That question expires.</li>
          </ul>
        </div>
      </section>

      <section className="card p-6">
        <h2 className="pixel text-xs uppercase leading-relaxed text-gold">Accounts & Unlimited</h2>
        <ul className="mt-3 list-disc space-y-1.5 pl-5 text-muted">
          <li>The daily matchday is free and needs no account. Sign in with Google to keep your streak and stats on every device.</li>
          <li><b className="text-gold">RABONA Unlimited</b> ($5/month) unlocks endless sets of seven, by topic or mixed.</li>
          <li>Unlimited is <b className="text-chalk">unranked</b>: it never affects leaderboards, streaks or daily stats. Upcoming daily questions are held back from it.</li>
        </ul>
      </section>

      <div className="text-center">
        <Link href="/play" className="btn-primary text-lg">Play today's seven →</Link>
      </div>
    </div>
  );
}
