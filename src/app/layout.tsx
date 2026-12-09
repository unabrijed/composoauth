import type { Metadata } from "next";
import localFont from "next/font/local";
import { Analytics } from "@vercel/analytics/next";
import { PageChrome } from "@/components/page-chrome";
import "./globals.css";

const geist = localFont({ src: "./fonts/geist-latin.woff2", variable: "--font-geist", weight: "100 900", display: "swap", fallback: ["Arial", "sans-serif"] });

export const metadata: Metadata = {
  title: { default: "composioauth — Know what stands between you and launch", template: "%s · composioauth" },
  description: "Understand OAuth setup, approval requirements, launch blockers and your next step. Research-backed guides for developers and agent builders.",
};
export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en" className={geist.variable} data-scroll-behavior="smooth"><body><a className="skip-link" href="#main">Skip to content</a><PageChrome>{children}</PageChrome><Analytics /></body></html>;
}
