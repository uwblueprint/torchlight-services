import type { Metadata } from "next";
import { Poppins } from "next/font/google";
import "./globals.css";

// The Figma design's typeface; weights match its 400/500/600 text styles.
const poppins = Poppins({
  variable: "--font-poppins",
  subsets: ["latin"],
  weight: ["400", "500", "600"],
});

export const metadata: Metadata = {
  title: "Torchlight Passport · Developer Handoff",
  description: "Low-fidelity implementation stubs for the Torchlight Passport worker and admin workflows.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${poppins.variable} h-full antialiased`}>
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
