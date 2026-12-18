import type { Metadata } from "next";
import { Geist_Mono } from "next/font/google";
import Link from "next/link";
import { AuthButton } from "@/components/auth-button";
import { ConnectionStatusDot } from "@/components/connection-status";
import { DemoReset } from "@/components/demo-reset";
import { ToastProvider } from "@/components/toast-provider";
import "./globals.css";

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
  { href: "/deck", label: "Deck" },
];

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body className={geistMono.variable}>
        <ToastProvider>
          <div className="min-h-screen">
            <header className="border-b border-edge bg-panel/80 backdrop-blur">
              <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-6 gap-y-2 px-5 py-3">
                <Link href="/" className="text-sm font-bold tracking-[0.2em] text-accent">
                  UPTIME<span className="text-white">RELAY</span>
                </Link>
                <nav className="flex flex-wrap gap-4">
                  {NAV.map((item) => (
                    <Link
                      key={item.href}
                      href={item.href}
                      className="text-[11px] uppercase tracking-[0.14em] text-white/55 hover:text-accent"
                    >
                      {item.label}
                    </Link>
                  ))}
                </nav>
                <div className="ml-auto flex items-center gap-4">
                  <AuthButton />
                  <ConnectionStatusDot />
                </div>
              </div>
            </header>
            <main className="mx-auto w-full max-w-6xl px-5 py-8">{children}</main>
            <DemoReset />
          </div>
        </ToastProvider>
      </body>
    </html>
  );
}
