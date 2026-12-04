import type { ReactNode } from "react";
import { PortalShell } from "@/components/portal-shell";

const links = [
  { href: "/worker/dashboard", label: "Funding & activity" },
  { href: "/worker/submit", label: "Add expense" },
  { href: "/worker/shifts", label: "Hours & mileage" },
  { href: "/worker/calculator", label: "Coverage calculator" },
];

export default function WorkerLayout({ children }: { children: ReactNode }) {
  return <PortalShell audience="Passport Worker" links={links}>{children}</PortalShell>;
}
