import type { Metadata } from "next";
import { Suspense } from "react";
import { requireAdmin } from "@/lib/auth";
import { TeamContent } from "./team-content";
import { TeamSkeleton } from "./team-skeleton";

export const metadata: Metadata = {
  title: "Team · Torchlight Passport",
};

// The AUTH-01 guard reads the session cookie, so this route is resolved per request and must
// not render ahead of it: no prerendered shell, and no protected markup before the verdict.
export const instant = false;

export default async function TeamPage() {
  await requireAdmin();

  return <main className="team-page">
    <Suspense fallback={<TeamSkeleton />}>
      <TeamContent />
    </Suspense>
  </main>;
}
