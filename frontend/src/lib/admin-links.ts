// Order and labels follow the Figma admin sidebar: Home, Participants, Receipts, Team, Invoices.
// Month end keeps its own entry so /admin/reports stays reachable from the nav.
export const adminLinks = [
  { href: "/admin/dashboard", label: "Home" },
  { href: "/admin/participants", label: "Participants" },
  { href: "/admin/ocr-review", label: "Receipts" },
  { href: "/admin/team", label: "Team" },
  { href: "/admin/invoicing", label: "Invoices" },
  { href: "/admin/reports", label: "Month end" },
];
