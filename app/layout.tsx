import type { Metadata } from "next";
import Script from "next/script";
import {
  Atkinson_Hyperlegible_Next,
  Bricolage_Grotesque,
  Instrument_Serif,
  JetBrains_Mono,
} from "next/font/google";
import { Toaster } from "sonner";
import { EcosystemBar } from "@/components/brand";
import { MotionEngine } from "@/components/motion-engine";
import "./globals.css";
import "./ecosystem-frame.css";

const bodyFont = Atkinson_Hyperlegible_Next({
  subsets: ["latin"],
  variable: "--font-atkinson",
  display: "swap",
  adjustFontFallback: false,
});
const headingFont = Bricolage_Grotesque({
  subsets: ["latin"],
  variable: "--font-bricolage",
  display: "swap",
  adjustFontFallback: false,
});
const serifFont = Instrument_Serif({
  subsets: ["latin"],
  weight: "400",
  style: ["normal", "italic"],
  variable: "--font-serif",
  display: "swap",
  adjustFontFallback: false,
});
const monoFont = JetBrains_Mono({
  subsets: ["latin"],
  weight: ["500", "600", "700"],
  variable: "--font-mono",
  display: "swap",
  adjustFontFallback: false,
});

export const metadata: Metadata = {
  metadataBase: new URL("https://careers.acesintelligence.xyz"),
  alternates: {
    canonical: "/",
  },
  title: {
    default: "ACES Careers — Open Roles & Specialist Opportunities",
    template: "ACES Careers — %s",
  },
  description:
    "Find open roles in data annotation, model evaluation, quality assurance, and engineering, or join the ACES Intelligence Domain Specialist Talent Pool.",
  openGraph: {
    type: "website",
    siteName: "ACES Careers",
    url: "https://careers.acesintelligence.xyz/",
    title: "ACES Careers — Open Roles & Specialist Opportunities",
    description:
      "Join vetted clinicians, lawyers, engineers, linguists, and multimodal evaluators shaping reliable AI. Transparent PHP & USD rates.",
    images: [
      {
        url: "/og-image.png",
        width: 1200,
        height: 630,
        alt: "ACES Careers — Remote work that makes AI better.",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "ACES Careers — Open Roles & Specialist Opportunities",
    description:
      "Join vetted clinicians, lawyers, engineers, linguists, and multimodal evaluators shaping reliable AI.",
    images: ["/og-image.png"],
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html
      lang="en"
      className={`${bodyFont.variable} ${headingFont.variable} ${serifFont.variable} ${monoFont.variable}`}
    >
      <body>
        <a className="skip-link" href="#main">
          Skip to content
        </a>
        <EcosystemBar />
        {children}
        <MotionEngine />
        <Toaster position="bottom-right" richColors closeButton />
        <Script src="/aces-logo.js" strategy="afterInteractive" />
        <Script src="https://cdn.vercel-insights.com/v1/script.js" strategy="afterInteractive" />
      </body>
    </html>
  );
}
