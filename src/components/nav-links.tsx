"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useOrg } from "@/components/org-provider";
import { prefetchMarketplace } from "@/lib/inventory-cache";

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
  const { org } = useOrg();

  return (
    <nav
      className="no-scrollbar flex w-full snap-x items-center gap-1 overflow-x-auto pb-1 lg:w-auto lg:overflow-visible lg:pb-0"
      aria-label="Primary"
    >
      {items.map((item) => {
        const active = isRouteActive(pathname, item.href);
        const onPrefetch =
          item.href === "/marketplace" ? () => prefetchMarketplace(org?.id) : undefined;
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={active ? "page" : undefined}
            onMouseEnter={onPrefetch}
            onFocus={onPrefetch}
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
