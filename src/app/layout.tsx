import type { Metadata, Viewport } from "next";
import { Pixelify_Sans, Press_Start_2P, VT323 } from "next/font/google";
import { cookies } from "next/headers";
import localFont from "next/font/local";
import Script from "next/script";
import { Ads } from "@/components/Ads";
import { Shell } from "@/components/Shell";
import { canonicalOrigin } from "@/lib/move";
import { I18nProvider } from "@/components/I18n";
import { LANG_COOKIE, isLang, isRtl } from "@/lib/i18n";
import { dictFor } from "@/i18n";
import "./globals.css";

const pixelify = Pixelify_Sans({ subsets: ["latin"], weight: ["400", "500", "600", "700"], variable: "--font-pixelify" });
const pressStart = Press_Start_2P({ subsets: ["latin"], weight: "400", variable: "--font-press-start" });
const vt323 = VT323({ subsets: ["latin"], weight: "400", variable: "--font-vt323" });
// The Latin pixel fonts have no Arabic letters: on Arabic pages Pixel AE (the owner's Arabic pixel font) goes first
// in the font stack (globals.css, html[lang=ar]); its unicode-range is Arabic only, so Latin words keep their own fonts.
const pixelAe = localFont({
  src: [{ path: "../fonts/pixel-ae-regular.woff2", weight: "400" }, { path: "../fonts/pixel-ae-bold.woff2", weight: "700" }],
  variable: "--font-arabic",
  display: "swap",
  fallback: [],
  adjustFontFallback: false,
  declarations: [
    { prop: "unicode-range", value: "U+0600-06FF, U+0750-077F, U+08A0-08FF, U+FB50-FDFF, U+FE70-FEFF, U+200C-200F" },
    { prop: "size-adjust", value: "115%" }, // a little larger than its own size so it sits with the Latin pixel fonts (130% made headings overflow)
  ],
});
// Digits only (U+0030–0039) in Press Start 2P, listed before Pixelify Sans: Pixelify's 2/5 read like Z/S
// ("25" looked like "28"). Press Start draws digits 12.5% above the baseline, so this digits-only copy has them
// moved down onto it (fontTools), and 72% makes them exactly cap height (875 × 0.72 ≈ Pixelify's 631). OFL.
const digits = localFont({
  src: "../fonts/press-start-2p-digits-baseline.woff2",
  variable: "--font-digits",
  display: "swap",
  fallback: [],
  adjustFontFallback: false,
  declarations: [
    { prop: "unicode-range", value: "U+0030-0039" },
    { prop: "size-adjust", value: "72%" },
  ],
});

// Press Start 2P squeezes its accented capitals (É, È, Ê, Ç, Ô…) to the height of the plain ones, so they read as small
// letters. This copy has only the accented letters, each the full-size plain letter with a pixel accent above it (or a
// cedilla below), built by scripts/press-start-accents.py. Listed before Press Start 2P wherever that font is used.
const accents = localFont({
  src: "../fonts/press-start-2p-accents.woff2",
  variable: "--font-accents",
  display: "swap",
  fallback: [],
  adjustFontFallback: false,
  declarations: [{ prop: "unicode-range", value: "U+00C0-00C4, U+00C7-00CF, U+00D1-00D6, U+00D9-00DD, U+00E0-00E4, U+00E7-00EF, U+00F1-00F6, U+00F9-00FD, U+00FF" }],
});

const ADSENSE_CLIENT = process.env.NEXT_PUBLIC_ADSENSE_CLIENT; // "ca-pub-…": turns on Google ads (components/Ads.tsx)
const DESCRIPTION = "Seven football questions a day. Everyone gets the same ones. Only the rarest correct answers win.";

// Link previews (WhatsApp, iMessage, X...). The card itself is opengraph-image.png next to this file; the
// coming-soon page has its own teaser card. metadataBase makes the image URL absolute on the real domain.
export const metadata: Metadata = {
  metadataBase: new URL(canonicalOrigin() ?? "https://playrabona.app"),
  title: "RABONA · The rare-answer football quiz",
  description: DESCRIPTION,
  openGraph: { type: "website", siteName: "RABONA", title: "RABONA · The rare-answer football quiz", description: DESCRIPTION, url: "/" },
  twitter: { card: "summary_large_image", title: "RABONA · The rare-answer football quiz", description: DESCRIPTION },
  // Home-screen app (see manifest.ts): full-screen on iPhone with the dark status bar.
  appleWebApp: { capable: true, title: "RABONA", statusBarStyle: "black-translucent" },
  // Lets Google AdSense verify the site (the ad script itself loads per player, see components/Ads.tsx).
  ...(ADSENSE_CLIENT ? { other: { "google-adsense-account": ADSENSE_CLIENT } } : {}),
};

// viewportFit "cover" lets the header paint behind the iPhone status bar (see the safe-area padding in Shell).
export const viewport: Viewport = { themeColor: "#0d0a24", width: "device-width", initialScale: 1, viewportFit: "cover" };

const CF_ANALYTICS_TOKEN = process.env.NEXT_PUBLIC_CF_ANALYTICS_TOKEN;

export default async function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const c = (await cookies()).get(LANG_COOKIE)?.value;
  const lang = isLang(c) ? c : "en";
  return (
    <html lang={lang} dir={isRtl(lang) ? "rtl" : "ltr"} className={`${pixelify.variable} ${pressStart.variable} ${vt323.variable} ${digits.variable} ${pixelAe.variable} ${accents.variable}`}>
      <body>
        <div className="stadium-bg" aria-hidden />
        <I18nProvider lang={lang} dict={dictFor(lang)}><Shell>{children}</Shell></I18nProvider>
        <Ads />
        {CF_ANALYTICS_TOKEN && (
          // Cloudflare Web Analytics: cookieless visitor counts (pages, countries, referrers).
          <Script defer src="https://static.cloudflareinsights.com/beacon.min.js" strategy="afterInteractive"
            data-cf-beacon={JSON.stringify({ token: CF_ANALYTICS_TOKEN })} />
        )}
      </body>
    </html>
  );
}
