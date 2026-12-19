"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

export interface NavItem {
  href: string;
  label: string;
}

function isRouteActive(pathname: string, href: string): boolean {
  if (href === "/") return pathname === "/";
  const segment = href.split("/")[1];
  return segment ? pathname === href || pathname.startsWith(`/${segment}/`) || pathname === `/${segment}` : false;
}

export function NavLinks({ items }: { items: NavItem[] }) {
  const pathname = usePathname();

  return (
    <nav
      className="no-scrollbar flex w-full snap-x items-center gap-1 overflow-x-auto pb-1 lg:w-auto lg:overflow-visible lg:pb-0"
      aria-label="Primary"
    >
      {items.map((item) => {
        const active = isRouteActive(pathname, item.href);
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={active ? "page" : undefined}
            className={`nav-link snap-start ${active ? "nav-link-active" : ""}`}
          >
            {active ? (
              <span className="h-1.5 w-1.5 rounded-full bg-purple" aria-hidden="true" />
            ) : null}
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}
