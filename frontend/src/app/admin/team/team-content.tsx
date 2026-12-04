import { getOnboardingOverview } from "@/lib/api/client";
import type { OnboardingOverview } from "@/lib/api/types";
import { getStaffToken } from "@/lib/auth";
import { TeamDirectory } from "./team-directory";
import { TeamLoadError } from "./team-load-error";

export async function TeamContent() {
  let overview: OnboardingOverview;
  try {
    overview = await getOnboardingOverview((await getStaffToken()) ?? undefined);
  } catch (error) {
    return <TeamLoadError
      error={error}
      linkHref="/admin/team"
      linkLabel="Try again"
      subject="team records"
      title="We could not open the team directory"
    />;
  }

  return <TeamDirectory
    approvedDomains={overview.approved_email_domains}
    users={overview.users.items}
  />;
}
