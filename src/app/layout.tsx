import { Suspense } from "react";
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
  { href: "/marketplace", label: "Marketplace" },
  { href: "/billings", label: "Billings" },
  { href: "/storekeeper/unit-north-01", label: "Storekeeper" },
  { href: "/immunity", label: "Immunity" },
  { href: "/ingest", label: "Ingest" },
  { href: "/org", label: "Org" },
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
            <header className="sticky top-0 z-[1000] border-b border-[#e5e1d8] bg-white/95 backdrop-blur-sm">
              <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-x-4 gap-y-2 px-4 py-2.5 sm:px-6 lg:flex-nowrap lg:px-8">
                <Link href="/" className="flex shrink-0 items-center gap-2">
                  <span className="brand-mark" aria-hidden="true">
                    UR
                  </span>
                  <span className="brand-wordmark">
                    Uptime<span className="text-forest-main">Relay</span>
                  </span>
                </Link>
                <div className="order-3 w-full min-w-0 lg:order-2 lg:w-auto lg:flex-1 lg:px-2">
                  <Suspense fallback={<div className="h-8" aria-hidden="true" />}>
                    <NavLinks items={NAV} />
                  </Suspense>
                </div>
                <div className="order-2 ml-auto flex shrink-0 items-center gap-1.5 sm:gap-2 lg:order-3">
                  <AuthButton />
                </div>
              </div>
            </header>
            <main className="mx-auto w-full max-w-7xl flex-1 px-3 py-5 sm:px-6 sm:py-8 lg:px-8">
              {children}
            </main>
            <footer className="border-t border-[#e5e1d8] bg-white">
              <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2 px-4 py-4 text-xs text-muted sm:px-6 lg:px-8">
                <div className="flex min-w-0 flex-wrap items-center gap-2">
                  <span className="font-display font-semibold text-forest-deep">
                    UptimeRelay
                  </span>
                  <span className="text-[#d7d1c4]">·</span>
                  <span>Hingna / Butibori MIDC spare-parts relay</span>
                </div>
                <div className="flex items-center gap-4">
                  <Link href="/rgp/RGP-DEMO-7F3A" className="hover:text-forest-deep">
                    Gate pass demo
                  </Link>
                  <Link href="/deck" className="hover:text-forest-deep">
                    Deck
                  </Link>
                </div>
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
