import type { Metadata, Viewport } from "next";
import { Pixelify_Sans, Press_Start_2P, VT323 } from "next/font/google";
import { cookies, headers } from "next/headers";
import localFont from "next/font/local";
import Script from "next/script";
import { Ads } from "@/components/Ads";
import { Shell } from "@/components/Shell";
import { canonicalOrigin } from "@/lib/move";
import { I18nProvider } from "@/components/I18n";
import { LANG_COOKIE, LINK_HEADER, isLang, isRtl, type Lang } from "@/lib/i18n";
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

// Link previews (WhatsApp, iMessage, X...), in the visitor's language: the card is public/og/<lang>.png (made with
// rabona-marketing's promo-posts/og.html). Preview fetchers send no cookies, so a link like playrabona.app/?lang=ar
// is how to share an Arabic preview (the middleware sets the language for that request). The coming-soon page has
// its own teaser card. metadataBase makes the image URL absolute on the real domain.
const PREVIEW: Record<Lang, { title: string; description: string; locale: string }> = {
  en: { title: "RABONA · The rare-answer football quiz", description: DESCRIPTION, locale: "en_GB" },
  es: { title: "RABONA · El quiz de fútbol de las respuestas raras", description: "Siete preguntas de fútbol al día, las mismas para todos. Solo ganan las respuestas correctas más raras.", locale: "es_ES" },
  fr: { title: "RABONA · Le quiz foot des réponses rares", description: "Sept questions de foot par jour, les mêmes pour tout le monde. Seules les bonnes réponses les plus rares gagnent.", locale: "fr_FR" },
  pt: { title: "RABONA · O quiz de futebol das respostas raras", description: "Sete perguntas de futebol por dia, as mesmas para todos. Só as respostas certas mais raras vencem.", locale: "pt_BR" },
  ar: { title: "رابونا · مسابقة الكورة اللي يفوز فيها الجواب النادر", description: "سبعة أسئلة كورة كل يوم، نفسها للكل. بس الإجابات الصحيحة الأندر تفوز.", locale: "ar_AR" },
};
export async function generateMetadata(): Promise<Metadata> {
  const c = (await cookies()).get(LANG_COOKIE)?.value;
  const lang: Lang = isLang(c) ? c : "en";
  const p = PREVIEW[lang], image = { url: `/og/${lang}.png`, width: 1200, height: 630, alt: p.title };
  // A language link (?lang=) leaves og:url out, so apps take the shared link itself, ?lang= included, as the page's
  // address and keep its preview in that language (Next always shortens "/?lang=ar" to the bare domain).
  const link = (await headers()).get(LINK_HEADER);
  return {
    metadataBase: new URL(canonicalOrigin() ?? "https://playrabona.app"),
    title: p.title,
    description: p.description,
    openGraph: { type: "website", siteName: "RABONA", title: p.title, description: p.description, ...(link ? {} : { url: "/" }), locale: p.locale, images: [image] },
    twitter: { card: "summary_large_image", title: p.title, description: p.description, images: [image.url] },
    // Home-screen app (see manifest.ts): full-screen on iPhone with the dark status bar.
    appleWebApp: { capable: true, title: "RABONA", statusBarStyle: "black-translucent" },
    // Lets Google AdSense verify the site (the ad script itself loads per player, see components/Ads.tsx).
    ...(ADSENSE_CLIENT ? { other: { "google-adsense-account": ADSENSE_CLIENT } } : {}),
  };
}

// viewportFit "cover" lets the header paint behind the iPhone status bar (see the safe-area padding in Shell).
export const viewport: Viewport = { themeColor: "#0d0a24", width: "device-width", initialScale: 1, viewportFit: "cover" };

const CF_ANALYTICS_TOKEN = process.env.NEXT_PUBLIC_CF_ANALYTICS_TOKEN;
// Google Analytics: the Google tag ("GTM-…", from Analytics → "Install manually") or a GA4 stream ID ("G-…"). Loads after the Consent Mode defaults below, so until a visitor
// accepts in the Clickio banner Google only gets cookieless pings; full visits once analytics_storage is granted.
const GA_ID = process.env.NEXT_PUBLIC_GA_ID;

// Clickio Consent (CMP, site 251247), as given on Clickio's "Install Clickio Consent → On-page code" page: first in
// <head>, before the ad script (components/Ads.tsx) and any Google tags. Google Consent Mode starts with everything
// denied, ads data redaction on, URL passthrough off, and re-applies a choice saved earlier (localStorage) at once.
const CONSENT_DEFAULTS = `window.dataLayer = window.dataLayer || [];
function gtag(){dataLayer.push(arguments);}
gtag('consent', 'default', {
  'ad_storage': 'denied',
  'analytics_storage': 'denied',
  'functionality_storage': 'denied',
  'personalization_storage': 'denied',
  'security_storage': 'denied',
  'ad_user_data': 'denied',
  'ad_personalization': 'denied',
  'wait_for_update': 1500
});
gtag('set', 'ads_data_redaction', true);
gtag('set', 'url_passthrough', false);
(function(){
  const s={adStorage:{storageName:"ad_storage",serialNumber:0},analyticsStorage:{storageName:"analytics_storage",serialNumber:1},functionalityStorage:{storageName:"functionality_storage",serialNumber:2},personalizationStorage:{storageName:"personalization_storage",serialNumber:3},securityStorage:{storageName:"security_storage",serialNumber:4},adUserData:{storageName:"ad_user_data",serialNumber:5},adPersonalization:{storageName:"ad_personalization",serialNumber:6}};let c=localStorage.getItem("__lxG__consent__v2");if(c){c=JSON.parse(c);if(c&&c.cls_val)c=c.cls_val;if(c)c=c.split("|");if(c&&c.length&&typeof c[14]!==undefined){c=c[14].split("").map(e=>e-0);if(c.length){let t={};Object.values(s).sort((e,t)=>e.serialNumber-t.serialNumber).forEach(e=>{t[e.storageName]=c[e.serialNumber]?"granted":"denied"});gtag("consent","update",t)}}}
})();`;

export default async function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const c = (await cookies()).get(LANG_COOKIE)?.value;
  const lang = isLang(c) ? c : "en";
  return (
    <html lang={lang} dir={isRtl(lang) ? "rtl" : "ltr"} className={`${pixelify.variable} ${pressStart.variable} ${vt323.variable} ${digits.variable} ${pixelAe.variable} ${accents.variable}`}>
      <head>
        {/* Default Consent Mode config, then the Clickio Consent main tag (see CONSENT_DEFAULTS above) */}
        {/* open the connections to Clickio early: its consent banner is the first thing new visitors see */}
        <link rel="preconnect" href="https://clickiocmp.com" />
        <link rel="dns-prefetch" href="https://s.clickiocdn.com" />
        <script dangerouslySetInnerHTML={{ __html: CONSENT_DEFAULTS }} />
        <script async type="text/javascript" src="//clickiocmp.com/t/consent_251247.js" />
        {/* Clickio real-time Core Web Vitals (page speed measurements for site 251247) */}
        <script defer data-cfasync="false" src="https://s.clickiocdn.com/t/251247_wv.js" />
      </head>
      {/* Clickio's consent script adds its own classes to <body> (clickio-cmp-in-scope…) before React hydrates */}
      <body suppressHydrationWarning>
        <div className="stadium-bg" aria-hidden />
        <I18nProvider lang={lang} dict={dictFor(lang)}><Shell>{children}</Shell></I18nProvider>
        <Ads />
        {/* Clickio Data Insights tracking (site 251247): Clickio says to put it in <body> on every page. No AMP pages here. */}
        <script defer src="https://s.clickiocdn.com/t/251247/di.js" />
        {GA_ID && /^(G|GTM)-[A-Z0-9]+$/.test(GA_ID) && (<>
          {/* "GTM-…" is the Google tag container Analytics gives on "Install manually"; "G-…" a plain GA4 stream */}
          <Script src={GA_ID.startsWith("GTM-") ? `https://www.googletagmanager.com/gtm.js?id=${GA_ID}` : `https://www.googletagmanager.com/gtag/js?id=${GA_ID}`} strategy="afterInteractive" />
          <Script id="ga4" strategy="afterInteractive">{`window.dataLayer = window.dataLayer || [];
function gtag(){dataLayer.push(arguments);}
gtag('js', new Date());${GA_ID.startsWith("GTM-") ? "" : `
gtag('config', '${GA_ID}');`}`}</Script>
        </>)}
        {CF_ANALYTICS_TOKEN && (
          // Cloudflare Web Analytics: cookieless visitor counts (pages, countries, referrers).
          <Script defer src="https://static.cloudflareinsights.com/beacon.min.js" strategy="afterInteractive"
            data-cf-beacon={JSON.stringify({ token: CF_ANALYTICS_TOKEN })} />
        )}
      </body>
    </html>
  );
}
