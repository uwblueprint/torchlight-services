import Link from "next/link";

// This boundary sits on the team segment rather than in [id] on purpose: the member page is a
// blocking route (instant = false), so a notFound() thrown there cannot render a boundary from the
// same segment and Next falls back to the built-in one, which renders nothing useful.
export default function TeamMemberNotFound() {
  return <main className="team-detail-page">
    <section className="onboarding-empty team-detail-not-found">
      <p className="stub-eyebrow">Team member</p>
      <h1>Account not found</h1>
      <p>We could not find a team member with this link. The account may have been removed, or the link may be out of date.</p>
      <Link className="onboarding-text-link" href="/admin/team">← Return to Team</Link>
    </section>
  </main>;
}
