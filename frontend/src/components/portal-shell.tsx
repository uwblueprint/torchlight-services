import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";
import { HelpIcon, SearchIcon, SettingsIcon } from "@/components/portal-icons";
import { PortalNav, type PortalLink } from "@/components/portal-nav";

type PortalAudience = "Passport Worker" | "Torchlight Admin";

type PortalShellProps = {
  audience: PortalAudience;
  links: PortalLink[];
  children: ReactNode;
};

export function PortalShell({ audience, links, children }: PortalShellProps) {
  return <div className="portal-frame">
    <aside className="portal-sidebar">
      <Link href="/" className="portal-brand"><Image className="portal-brand-mark" src="/brand/torchlight-mark.png" alt="" width={20} height={26} /><strong>Torchlight Beacon</strong></Link>
      <PortalNav audience={audience} links={links} />
    </aside>
    <div className="portal-main">
      <header className="portal-topbar">
        {/* Figma puts one workspace-wide search above every admin page. There is no search backend
            yet, so the field stays inert rather than pretending to query the directories. */}
        <label className="portal-search">
          <SearchIcon />
          <span className="onboarding-sr-only">Search the workspace</span>
          <input
            disabled
            placeholder="Search participants, receipts, team…"
            title="Workspace search is not connected yet"
            type="search"
          />
          <span aria-hidden="true" className="portal-search-clear">×</span>
        </label>
        <div className="portal-topbar-right">
          <button aria-label="Help" className="portal-icon-button" disabled title="Help is not available yet" type="button"><HelpIcon /></button>
          <button aria-label="Settings" className="portal-icon-button" disabled title="Settings are not available yet" type="button"><SettingsIcon /></button>
        </div>
      </header>
      {children}
    </div>
  </div>;
}
