import type { Metadata, Viewport } from "next";
import { Barlow, Big_Shoulders, JetBrains_Mono } from "next/font/google";
import { Shell } from "@/components/Shell";
import "./globals.css";

const display = Big_Shoulders({ subsets: ["latin"], weight: ["600", "800", "900"], variable: "--font-big-shoulders" });
const body = Barlow({ subsets: ["latin"], weight: ["400", "500", "600", "700"], variable: "--font-barlow" });
const mono = JetBrains_Mono({ subsets: ["latin"], weight: ["500", "700"], variable: "--font-jetbrains" });

export const metadata: Metadata = {
  title: "RABONA · The rare-answer football quiz",
  description: "Seven football questions a day. Everyone gets the same ones. Only the rarest correct answers win.",
};

export const viewport: Viewport = { themeColor: "#050907", width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className={`${display.variable} ${body.variable} ${mono.variable}`}>
      <body>
        <div className="stadium-bg" aria-hidden />
        <Shell>{children}</Shell>
      </body>
    </html>
  );
}
