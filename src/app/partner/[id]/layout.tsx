import type { Metadata } from "next";

/** Partners' private stats pages stay out of search engines. */
export const metadata: Metadata = { title: "Partner · RABONA", robots: { index: false, follow: false } };
export default function PartnerLayout({ children }: { children: React.ReactNode }) { return children; }
