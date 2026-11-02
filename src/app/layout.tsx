import type { Metadata, Viewport } from "next";
import { Pixelify_Sans, Press_Start_2P, VT323 } from "next/font/google";
import { Shell } from "@/components/Shell";
import "./globals.css";

const pixelify = Pixelify_Sans({ subsets: ["latin"], weight: ["400", "500", "600", "700"], variable: "--font-pixelify" });
const pressStart = Press_Start_2P({ subsets: ["latin"], weight: "400", variable: "--font-press-start" });
const vt323 = VT323({ subsets: ["latin"], weight: "400", variable: "--font-vt323" });

export const metadata: Metadata = {
  title: "RABONA · The rare-answer football quiz",
  description: "Seven football questions a day. Everyone gets the same ones. Only the rarest correct answers win.",
};

// viewportFit "cover" lets the header paint behind the iPhone status bar (see the safe-area padding in Shell).
export const viewport: Viewport = { themeColor: "#0d0a24", width: "device-width", initialScale: 1, viewportFit: "cover" };

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className={`${pixelify.variable} ${pressStart.variable} ${vt323.variable}`}>
      <body>
        <div className="stadium-bg" aria-hidden />
        <Shell>{children}</Shell>
      </body>
    </html>
  );
}
