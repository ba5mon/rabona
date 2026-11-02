import Link from "next/link";

export function LegalPage({ title, effective, children }: { title: string; effective: string; children: React.ReactNode }) {
  return (
    <article className="mx-auto max-w-3xl">
      <h1 className="pixel text-xl uppercase leading-relaxed text-pitch sm:text-2xl">{title}</h1>
      <p className="mt-2 text-sm text-dim">Effective {effective}</p>
      <div className="legal mt-8 space-y-6 text-muted">{children}</div>
      <p className="mt-10 text-sm text-dim">
        <Link href="/privacy" className="underline hover:text-chalk">Privacy Policy</Link> · <Link href="/terms" className="underline hover:text-chalk">Terms of Service</Link> · <Link href="/refunds" className="underline hover:text-chalk">Refund Policy</Link>
      </p>
    </article>
  );
}

export function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section>
      <h2 className="pixel text-xs uppercase leading-relaxed text-gold">{title}</h2>
      <div className="mt-2 space-y-2 leading-relaxed">{children}</div>
    </section>
  );
}
