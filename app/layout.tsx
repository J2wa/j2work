import { SiteAnalytics } from "@/components/site-analytics";
import type { Metadata } from "next";
import Script from "next/script";
import { Inter, JetBrains_Mono, Plus_Jakarta_Sans } from "next/font/google";
import { EcosystemBar } from "@/components/brand";
import { MotionEngine } from "@/components/motion-engine";
import { ThemedToaster } from "@/components/theme-toggle";
import "./globals.css";
import "./intake.css";
import "./ecosystem-frame.css";

const interFont = Inter({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700", "800"],
  variable: "--font-inter",
  display: "swap",
  adjustFontFallback: false,
});
const jakartaFont = Plus_Jakarta_Sans({
  subsets: ["latin"],
  weight: ["500", "600", "700", "800"],
  variable: "--font-jakarta",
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

const THEME_INIT_SCRIPT = `(function(){try{var t=localStorage.getItem("aces-theme");var m=t==="dark"?"dark":"light";document.documentElement.dataset.theme=m;document.documentElement.style.colorScheme=m;}catch(e){document.documentElement.dataset.theme="light";document.documentElement.style.colorScheme="light";}})();`;

export const metadata: Metadata = {
  metadataBase: new URL("https://careers.acesintelligence.xyz"),
  title: {
    default: "ACES Careers — Open Roles & Specialist Opportunities",
    template: "ACES Careers — %s",
  },
  description:
    "Find open roles in data annotation, model evaluation, quality assurance, and engineering, or join the ACES Intelligence Domain Specialist Talent Pool.",
  openGraph: {
    type: "website",
    siteName: "ACES Careers",
    title: "ACES Careers — Open Roles & Specialist Opportunities",
    description:
      "Join vetted clinicians, lawyers, engineers, linguists, and multimodal evaluators shaping reliable AI. Explore open roles and specialist projects.",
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
      data-theme="light"
      suppressHydrationWarning
      className={`${interFont.variable} ${jakartaFont.variable} ${monoFont.variable}`}
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body>
        <a className="skip-link" href="#main">
          Skip to content
        </a>
        <EcosystemBar />
        {children}
        <MotionEngine />
        <ThemedToaster />
        <Script src="/aces-logo.js" strategy="afterInteractive" />
        <SiteAnalytics />
      </body>
    </html>
  );
}
