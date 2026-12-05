"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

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
        <span className="portal-nav-icon" aria-hidden="true">{link.label.slice(0, 1)}</span>{link.label}<span className="portal-nav-arrow" aria-hidden="true">→</span>
      </Link>;
    })}
  </nav>;
}
