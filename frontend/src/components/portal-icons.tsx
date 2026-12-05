import type { SVGProps } from "react";

// Outline icons transcribed from the Figma admin/worker sidebars. Every glyph shares the same
// 24-unit grid, 1.6 stroke, and currentColor so the nav and the top bar stay visually consistent.
type IconProps = SVGProps<SVGSVGElement>;

const stroke = {
  fill: "none",
  stroke: "currentColor",
  strokeLinecap: "round",
  strokeLinejoin: "round",
  strokeWidth: 1.6,
  viewBox: "0 0 24 24",
} as const;

function Svg({ children, ...props }: IconProps) {
  return <svg aria-hidden="true" height="18" width="18" {...stroke} {...props}>{children}</svg>;
}

export function HomeIcon(props: IconProps) {
  return <Svg {...props}><path d="M4 10.4 12 4l8 6.4V20a1 1 0 0 1-1 1h-4.5v-6h-5v6H5a1 1 0 0 1-1-1z" /></Svg>;
}

export function ParticipantsIcon(props: IconProps) {
  return <Svg {...props}>
    <circle cx="9" cy="8.5" r="3" />
    <path d="M3.6 20a5.6 5.6 0 0 1 10.8 0" />
    <path d="M16.2 5.9a2.6 2.6 0 0 1 0 5.1" />
    <path d="M17.6 14.7a4.2 4.2 0 0 1 3.2 4.1" />
  </Svg>;
}

export function ReceiptIcon(props: IconProps) {
  return <Svg {...props}>
    <path d="M6 3h12v18l-3-2-3 2-3-2-3 2z" />
    <path d="M9.2 8.4h5.6M9.2 12.2h5.6" />
  </Svg>;
}

export function PersonIcon(props: IconProps) {
  return <Svg {...props}>
    <circle cx="12" cy="8.4" r="3.2" />
    <path d="M5.2 20a6.8 6.8 0 0 1 13.6 0" />
  </Svg>;
}

export function InvoiceIcon(props: IconProps) {
  return <Svg {...props}>
    <path d="M6.8 3h6.6L18 7.6V21H6.8z" />
    <path d="M13.4 3v4.6H18" />
    <path d="M9.8 12.4h5.4M9.8 16.2h5.4" />
  </Svg>;
}

export function CalendarIcon(props: IconProps) {
  return <Svg {...props}>
    <rect height="15" rx="2" width="17" x="3.5" y="5" />
    <path d="M8 3v4M16 3v4M3.5 10h17" />
  </Svg>;
}

export function DashboardIcon(props: IconProps) {
  return <Svg {...props}>
    <rect height="7" rx="1.4" width="7" x="4" y="4" />
    <rect height="7" rx="1.4" width="7" x="13" y="4" />
    <rect height="7" rx="1.4" width="7" x="4" y="13" />
    <rect height="7" rx="1.4" width="7" x="13" y="13" />
  </Svg>;
}

export function AddExpenseIcon(props: IconProps) {
  return <Svg {...props}>
    <path d="M5 3h10v18l-2.5-1.7L10 21l-2.5-1.7L5 21z" />
    <path d="M8.2 8.4h3.6M10 6.6v3.6" />
    <path d="M15.5 12.4H21M18.2 9.7v5.4" />
  </Svg>;
}

export function ClockIcon(props: IconProps) {
  return <Svg {...props}>
    <circle cx="12" cy="12" r="8.4" />
    <path d="M12 7.4V12l3 1.9" />
  </Svg>;
}

export function CalculatorIcon(props: IconProps) {
  return <Svg {...props}>
    <rect height="18" rx="2" width="14" x="5" y="3" />
    <path d="M8.6 7.6h6.8" />
    <path d="M8.6 12.4h.01M12 12.4h.01M15.4 12.4h.01M8.6 16.4h.01M12 16.4h.01M15.4 16.4h.01" strokeWidth="2.2" />
  </Svg>;
}

export function SearchIcon(props: IconProps) {
  return <Svg {...props}>
    <circle cx="11" cy="11" r="6.4" />
    <path d="m15.8 15.8 4 4" />
  </Svg>;
}

export function HelpIcon(props: IconProps) {
  return <Svg {...props}>
    <circle cx="12" cy="12" r="8.6" />
    <path d="M9.7 9.6a2.4 2.4 0 0 1 4.7.6c0 1.7-2.4 1.9-2.4 3.5" />
    <path d="M12 17.2h.01" strokeWidth="2.2" />
  </Svg>;
}

export function SettingsIcon(props: IconProps) {
  return <Svg {...props}>
    <circle cx="12" cy="12" r="3" />
    <path d="M19.1 14.7a1.6 1.6 0 0 0 .3 1.8l.1.1a1.9 1.9 0 1 1-2.7 2.7l-.1-.1a1.6 1.6 0 0 0-2.7 1.1 1.9 1.9 0 1 1-3.8 0 1.6 1.6 0 0 0-2.7-1.1l-.1.1a1.9 1.9 0 1 1-2.7-2.7l.1-.1a1.6 1.6 0 0 0-1.1-2.7 1.9 1.9 0 1 1 0-3.8 1.6 1.6 0 0 0 1.1-2.7l-.1-.1a1.9 1.9 0 1 1 2.7-2.7l.1.1a1.6 1.6 0 0 0 1.8.3 1.6 1.6 0 0 0 .9-1.4 1.9 1.9 0 1 1 3.8 0 1.6 1.6 0 0 0 2.7 1.1l.1-.1a1.9 1.9 0 1 1 2.7 2.7l-.1.1a1.6 1.6 0 0 0 1.1 2.7 1.9 1.9 0 1 1 0 3.8 1.6 1.6 0 0 0-1.4.9z" />
  </Svg>;
}

// Nav links are keyed by route, so a sidebar entry gets the matching Figma glyph without every
// link object carrying an icon component.
export function PortalNavIcon({ href }: { href: string }) {
  if (href === "/admin/dashboard") return <HomeIcon />;
  if (href === "/admin/participants") return <ParticipantsIcon />;
  if (href === "/admin/ocr-review") return <ReceiptIcon />;
  if (href === "/admin/team") return <PersonIcon />;
  if (href === "/admin/invoicing") return <InvoiceIcon />;
  if (href === "/admin/reports") return <CalendarIcon />;
  if (href === "/worker/dashboard") return <DashboardIcon />;
  if (href === "/worker/submit") return <AddExpenseIcon />;
  if (href === "/worker/shifts") return <ClockIcon />;
  if (href === "/worker/calculator") return <CalculatorIcon />;
  return <HomeIcon />;
}
