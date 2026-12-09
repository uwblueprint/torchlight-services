"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { PortalNavIcon } from "@/components/portal-icons";

export type PortalLink = {
  href: string;
  label: string;
};

// The Figma sidebars are one flat list with no group headings, so the nav renders links in order.
export function PortalNav({ audience, links }: { audience: string; links: PortalLink[] }) {
  const pathname = usePathname();

  return <nav className="portal-nav" aria-label={`${audience} pages`}>
    {links.map((link) => {
      const isActive = pathname === link.href || (link.href !== "/" && pathname.startsWith(`${link.href}/`));

      return <Link
        aria-current={isActive ? "page" : undefined}
        className={`portal-nav-link${isActive ? " is-active" : ""}`}
        href={link.href}
        key={link.href}
      >
        <span className="portal-nav-icon"><PortalNavIcon href={link.href} /></span>{link.label}
      </Link>;
    })}
  </nav>;
}
