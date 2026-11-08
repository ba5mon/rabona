"use client";
import Link from "next/link";
import { useAccount } from "@/lib/account";
import { hasUnlimited, KOFI_URL } from "@/lib/support";

export default function SupportPage() {
  const { data } = useAccount();
  const paid = hasUnlimited(data);
  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <section className="card relative overflow-hidden p-7 text-center sm:p-10">
        <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-pitch via-gold to-pitch" />
        <p className="chip !border-gold/40 !text-gold">Support RABONA</p>
        <h1 className="pixel mt-4 text-xl uppercase leading-relaxed sm:text-2xl">Keep the ball<br />rolling</h1>
        <p className="mx-auto mt-4 max-w-lg text-lg text-muted">
          RABONA is an independent fan game. New questions every day, servers and checking every answer all take time
          and money. If you enjoy it, a small tip helps keep it going.
        </p>
      </section>

      {paid ? (
        <section className="card card-solid p-6 text-center">
          <p className="pixel text-[10px] uppercase text-pitch">You already support RABONA ❤️</p>
          <p className="mt-3 text-muted">Your Unlimited keeps the game going. Thank you!</p>
          <p className="mt-3 text-sm text-dim">
            Want to give a little extra? You can still <a href={KOFI_URL} target="_blank" rel="noopener noreferrer" className="underline hover:text-chalk">leave a tip on Ko-fi</a>.
          </p>
        </section>
      ) : (
        <section className="card card-solid flex flex-col items-center p-6 text-center">
          <p className="pixel text-[10px] uppercase text-pitch">❤️ Leave a tip</p>
          <p className="mt-3 max-w-md text-muted">
            A one-off tip on Ko-fi, any amount. It doesn&apos;t unlock anything in the game.
          </p>
          <a href={KOFI_URL} target="_blank" rel="noopener noreferrer" className="btn-primary mt-5">Tip on Ko-fi</a>
        </section>
      )}

      <p className="text-center text-sm text-dim">
        Tips are handled by Ko-fi, not RABONA, and aren&apos;t covered by our <Link href="/refunds" className="underline hover:text-muted">Refund Policy</Link>.
        The daily game stays free for everyone.
      </p>
    </div>
  );
}
