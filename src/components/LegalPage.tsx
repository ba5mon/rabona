import Link from "next/link";

export function LegalPage({ title, effective, children }: { title: string; effective: string; children: React.ReactNode }) {
  return (
    <article className="mx-auto max-w-3xl">
      <h1 className="display text-5xl font-black uppercase leading-none">{title}</h1>
      <p className="mt-2 text-sm text-dim">Effective {effective}</p>
      <div className="legal mt-8 space-y-6 text-muted">{children}</div>
      <p className="mt-10 text-sm text-dim">
        <Link href="/privacy" className="underline hover:text-chalk">Privacy Policy</Link> · <Link href="/terms" className="underline hover:text-chalk">Terms of Service</Link>
      </p>
    </article>
  );
}

export function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section>
      <h2 className="display text-2xl font-extrabold uppercase text-chalk">{title}</h2>
      <div className="mt-2 space-y-2 leading-relaxed">{children}</div>
    </section>
  );
}
