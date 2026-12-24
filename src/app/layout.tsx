import type { Metadata } from "next";
import { Geist_Mono, Inter, Manrope } from "next/font/google";
import Link from "next/link";
import { AuthButton } from "@/components/auth-button";
import { DemoReset } from "@/components/demo-reset";
import { NavLinks } from "@/components/nav-links";
import { NavProgressBar } from "@/components/nav-progress-bar";
import { OrgProvider } from "@/components/org-provider";
import { ToastProvider } from "@/components/toast-provider";
import "./globals.css";

const manrope = Manrope({
  variable: "--font-manrope",
  subsets: ["latin"],
});

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "UptimeRelay",
  description: "Industrial uptime relay console",
};

const NAV = [
  { href: "/crisis", label: "Crisis" },
  { href: "/storekeeper/unit-north-01", label: "Storekeeper" },
  { href: "/ingest", label: "Ingest" },
  { href: "/rgp/RGP-DEMO-7F3A", label: "RGP" },
  { href: "/immunity", label: "Immunity" },
  { href: "/marketplace", label: "Marketplace" },
  { href: "/org", label: "Org" },
  { href: "/deck", label: "Deck" },
];

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html
      lang="en"
      data-scroll-behavior="smooth"
      className={`${manrope.variable} ${inter.variable} ${geistMono.variable}`}
    >
      <body>
        <NavProgressBar />
        <ToastProvider>
          <OrgProvider>
            <div className="flex min-h-screen flex-col">
            <header className="sticky top-0 z-[1000] border-b border-edge bg-paper-bright/88 backdrop-blur-xl">
              <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-x-2.5 gap-y-2 px-3 py-2.5 sm:gap-x-4 sm:gap-y-2.5 sm:px-6 sm:py-3 lg:flex-nowrap lg:px-8">
                <Link href="/" className="flex shrink-0 items-center gap-2 sm:gap-2.5">
                  <span className="brand-mark" aria-hidden="true">
                    UR
                  </span>
                  <span className="brand-wordmark">
                    UPTIME<span className="text-forest-main">RELAY</span>
                  </span>
                </Link>
                <div className="order-3 w-full min-w-0 lg:order-2 lg:w-auto lg:flex-1 lg:px-2">
                  <NavLinks items={NAV} />
                </div>
                <div className="order-2 ml-auto flex shrink-0 items-center gap-1.5 sm:gap-2 lg:order-3">
                  <AuthButton />
                </div>
              </div>
            </header>
            <main className="mx-auto w-full max-w-7xl flex-1 px-3 py-5 sm:px-6 sm:py-8 lg:px-8">
              {children}
            </main>
            <footer className="border-t border-edge/80 bg-paper/70">
              <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2 px-3 py-4 text-[11px] text-muted sm:gap-3 sm:px-6 sm:py-5 lg:px-8">
                <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
                  <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-forest-main" aria-hidden="true" />
                  <span className="font-display font-bold uppercase tracking-[0.14em] text-forest-deep">
                    UptimeRelay
                  </span>
                  <span className="hidden text-edge-strong sm:inline">·</span>
                  <span className="text-[10px] sm:text-[11px]">Hingna / Butibori MIDC industrial relay network</span>
                </div>
                <span className="font-mono text-[10px] uppercase tracking-[0.12em]">
                  Junction console
                </span>
              </div>
            </footer>
            <DemoReset />
          </div>
          </OrgProvider>
        </ToastProvider>
      </body>
    </html>
  );
}
