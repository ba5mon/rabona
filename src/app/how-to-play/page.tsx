import Link from "next/link";
import { RarityChip } from "@/components/Rarity";
import { RARITY_TIERS } from "@/lib/shared";
import { T } from "@/components/T";

export const metadata = { title: "How to play · RABONA" };

const STEPS = [
  { n: "01", t: "Same seven for everyone", d: "Every day at 00:00 UTC a new matchday drops: seven football questions, identical for every player in every time zone." },
  { n: "02", t: "25 seconds, one shot", d: "Each question has many correct answers. Type one. The clock starts when the question appears and whatever you've typed is submitted at the whistle." },
  { n: "03", t: "Correct is not enough", d: "Wrong answers score 0. Correct answers score by rarity: the more obscure the answer, the more it's worth." },
  { n: "04", t: "Climb the tables", d: "Points add up to a daily score out of 700, plus weekly, monthly and all-time tables. Keep a daily streak going." },
];

export default function HowToPlay() {
  return (
    <div className="space-y-10">
      <header>
        <h1 className="pixel text-xl uppercase leading-relaxed text-pitch sm:text-2xl"><T>{"How to play"}</T></h1>
        <p className="mt-3 max-w-2xl text-lg text-muted"><T>{"RABONA rewards football knowledge that goes deeper than everybody else's. The obvious answer is fine; the forgotten one wins."}</T></p>
      </header>

      <section className="grid gap-4 sm:grid-cols-2">
        {STEPS.map((s) => (
          <div key={s.n} className="card p-6">
            <p className="scoreboard text-sm text-pitch">{s.n}</p>
            <h2 className="pixel mt-1 text-xs uppercase leading-relaxed text-gold"><T>{s.t}</T></h2>
            <p className="mt-2 text-muted"><T>{s.d}</T></p>
          </div>
        ))}
      </section>

      <section className="card p-6">
        <h2 className="pixel text-sm uppercase leading-relaxed text-gold"><T>{"Rarity tiers"}</T></h2>
        <p className="mt-2 text-muted">
          <T>{"Every accepted answer has a fixed rarity, set in advance and the same for every player. It measures how familiar the answer is: how much fans read about it (Wikipedia readership over the past year), checked against our curated answer lists and reviewed by hand. A rare answer stays rare however many people find it."}</T>
        </p>
        <div className="mt-5 overflow-x-auto">
          <table className="w-full min-w-[28rem] text-left">
            <thead className="text-xs uppercase tracking-[.16em] text-dim">
              <tr><th className="py-2"><T>{"Tier"}</T></th><th><T>{"What it means"}</T></th><th className="text-right"><T>{"Points"}</T></th></tr>
            </thead>
            <tbody className="divide-y divide-line">
              {RARITY_TIERS.map((t) => (
                <tr key={t.id}>
                  <td className="py-3"><RarityChip rarity={t.id} /></td>
                  <td className="text-muted"><T>{t.blurb}</T></td>
                  <td className="scoreboard text-right text-xl font-bold" style={{ color: t.color }}>{t.points}</td>
                </tr>
              ))}
              <tr><td className="py-3"><RarityChip rarity={null} /></td><td className="text-muted"><T>{"Incorrect, blank or too late"}</T></td><td className="scoreboard text-right text-xl font-bold text-danger">0</td></tr>
            </tbody>
          </table>
        </div>
      </section>

      <section className="grid gap-4 md:grid-cols-2">
        <div className="card p-6">
          <h2 className="pixel text-xs uppercase leading-relaxed text-gold"><T>{"Answer checking"}</T></h2>
          <ul className="mt-3 list-disc space-y-1.5 pl-5 text-muted">
            <li><T>{"Answers are checked on the server against a curated football database. They're never in your browser."}</T></li>
            <li><T>{"Accents, capitals and punctuation don't matter:"}</T> <i><T>{"Modric"}</T></i> = <i><T>{"Luka Modrić"}</T></i><T>{". Close to a right answer? You get a"}</T> <i><T>{"Did you mean…?"}</T></i> <T>{"and choose yes or no, with the clock stopped."}</T></li>
            <li><T>{"Nicknames and short forms work:"}</T> <i><T>{"CR7"}</T></i>, <i><T>{"Man Utd"}</T></i>, <i><T>{"PSG"}</T></i>, <i><T>{"FC Bayern"}</T></i>, <i><T>{"Chicharito"}</T></i>.</li>
            <li><T>{"Surnames alone count only if they can't mean two valid answers (two Müllers? Be specific)."}</T></li>
            <li><T>{"Questions with a time range (e.g. \"up to 2025\") only accept answers inside it."}</T></li>
          </ul>
        </div>
        <div className="card p-6">
          <h2 className="pixel text-xs uppercase leading-relaxed text-gold"><T>{"Fixed scores"}</T></h2>
          <ul className="mt-3 list-disc space-y-1.5 pl-5 text-muted">
            <li><T>{"Your points are locked in the moment you answer. Nothing other players do changes them."}</T></li>
            <li><T>{"Results show what other fans answered, for fun. It doesn't affect anyone's score."}</T></li>
            <li><T>{"Each question also shows the rarest answer anyone gave that day, and once the day is over, a few deep cuts nobody found."}</T></li>
            <li><T>{"Tiers are relative to the question: an answer is compared with the other right answers to that question."}</T></li>
            <li><T>{"Leaving mid-question doesn't pause the clock. That question expires."}</T></li>
          </ul>
        </div>
      </section>

      <section className="card p-6">
        <h2 className="pixel text-xs uppercase leading-relaxed text-gold"><T>{"Accounts & Unlimited"}</T></h2>
        <ul className="mt-3 list-disc space-y-1.5 pl-5 text-muted">
          <li><T>{"The daily matchday is free and needs no account. Sign in with Google to keep your streak and stats on every device."}</T></li>
          <li><b className="text-gold"><T>{"RABONA Unlimited"}</T></b> <T>{"($5/month) unlocks endless sets of seven, by topic or mixed."}</T></li>
          <li><T>{"Unlimited is"}</T> <b className="text-chalk"><T>{"unranked"}</T></b><T>{": it never affects leaderboards, streaks or daily stats. Upcoming daily questions are held back from it."}</T></li>
        </ul>
      </section>

      <div className="text-center">
        <Link href="/play" className="btn-primary text-lg"><T>{"Play today's seven →"}</T></Link>
      </div>
    </div>
  );
}
