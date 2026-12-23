import { notFound } from "next/navigation";
import { getActingUser } from "@/lib/acting-user";
import { closedRefusalText, ROLES_ALLOWED_TO_REOPEN_SYSTEM } from "@/lib/system-closed";
import { loadOscalPackage, OSCAL_APP_NS } from "@/lib/oscal/package-builder";
import { OscalPackageReview } from "./OscalPackageReview";
import { accessState } from "@/components/access/access-state";

/**
 * A System's OSCAL Package as a page to review and print (#445, PRD #440), at `/systems/<id>/oscal-package`. Built from the same
 * `loadOscalPackage` as the download (`/api/systems/<id>/oscal-package`), so the two can't disagree, with the same access rules: an
 * unknown or invisible System is not found (404), a Rejected or Not selected one is refused. A page can't choose a 409 once it has
 * started rendering, so the refusal is a message in the page with the same text the download answers with.
 */
export default async function OscalPackageReviewPage({ params }: PageProps<"/systems/[id]/oscal-package">) {
  const { id } = await params;
  const user = await getActingUser();
  if (!user) return accessState({ page: "oscal-package", state: "no-user" });

  const result = await loadOscalPackage(id, user);
  if (result.kind === "not-found") notFound();
  if (result.kind === "closed") {
    return accessState({
      page: "oscal-package",
      state: "closed",
      user,
      path: `/systems/${id}/oscal-package`,
      title: "OSCAL Package is closed",
      text: `${closedRefusalText(result.status)}.`,
      // A Rejected System is final; a Not selected one can be reopened (ADR 0015).
      askRoles: result.status === "NOT_SELECTED" ? ROLES_ALLOWED_TO_REOPEN_SYSTEM : "nobody",
      back: { href: `/systems/${id}`, label: "Back to the System" },
    });
  }
  return <OscalPackageReview pkg={result.pkg} systemId={result.system.id} appNs={OSCAL_APP_NS} auditor={user.role === "INTERNAL_AUDITOR"} />;
}
