import Link from "next/link";
import { getActingUser } from "@/lib/acting-user";
import { prisma } from "@/lib/prisma";
import { READ_SNAPSHOT } from "@/lib/read-transaction";
import { visibleSystemsWhere } from "@/lib/system-visibility";
import { canCurateBoundaries, canManageBoundaryMembers } from "@/lib/compliance-boundary";
import { readBoundaryStatement } from "@/lib/boundary-statement";
import { readBoundaryPerimeter } from "@/lib/boundary-perimeter";
import { readBoundaryComplianceTrends } from "@/lib/compliance-snapshots";
import { listBoundaryReleases } from "@/lib/oscal/boundary-releases";
import { getBoundary, getBoundaryCompliance, loadMemberCandidates, loadPreparedCandidates } from "@/lib/compliance-boundary-data";
import "@/app/home/home.css";
import "../compliance-boundaries.css";
import { BoundaryView } from "./BoundaryView";
import { accessState } from "@/components/access/access-state";

/**
 * One Compliance Boundary (#418): its Frameworks, Business Unit, Boundary Owner and members. Every signed-in role reads it and
 * sees every member's name; a member links to its System page only when the acting user may see that System
 * (`visibleSystemsWhere`). The Boundary Owner, a Compliance Manager and an Admin add and remove Systems; a Compliance Manager
 * and an Admin edit the Boundary. Read in one snapshot.
 */
export default async function ComplianceBoundaryPage({ params }: PageProps<"/compliance-boundaries/[id]">) {
  const { id } = await params;
  const user = await getActingUser();

  if (!user) {
    return accessState({ page: "compliance-boundaries", state: "no-user" });
  }

  const data = await prisma.$transaction(async (tx) => {
    const boundary = await getBoundary(id, tx);
    if (!boundary) return null;
    const where = await visibleSystemsWhere(user, tx);
    const visible = await tx.system.findMany({ where: { AND: [{ id: { in: boundary.members.map((member) => member.systemId) } }, where] }, select: { id: true } });
    const manage = canManageBoundaryMembers(user, { boundaryOwnerId: boundary.boundaryOwner?.id ?? null });
    // A retired Boundary is a read-only record: no Compliance Percentage, no candidates (#424).
    const active = boundary.retirement === null;
    const compliance = active ? await getBoundaryCompliance(id, boundary.frameworks.map((framework) => framework.id), tx) : [];
    const trends = active ? await readBoundaryComplianceTrends(id, tx) : {};
    const statement = (await readBoundaryStatement(id, user, tx))!;
    const releases = await listBoundaryReleases(id, tx);
    const perimeter = active ? await readBoundaryPerimeter(id, user, tx) : null;
    return { boundary, compliance, trends, statement, perimeter, releases, linkableSystemIds: visible.map((system) => system.id), candidates: manage && active ? await loadMemberCandidates(id, tx) : [], prepared: manage && active ? await loadPreparedCandidates(id, tx) : [] };
  }, READ_SNAPSHOT);

  if (!data) {
    return accessState({ page: "compliance-boundaries", state: "missing", user, path: `/compliance-boundaries/${id}`, thing: "Compliance Boundary", back: { href: "/compliance-boundaries", label: "Compliance Boundaries" } });
  }

  const { boundary, compliance, trends, statement, perimeter, releases, linkableSystemIds, candidates, prepared } = data;
  const canManageMembers = canManageBoundaryMembers(user, { boundaryOwnerId: boundary.boundaryOwner?.id ?? null });
  // Keyed on the acting user, so switching user starts from a clean state; a refresh after a change keeps the open drawer.
  return (
    <BoundaryView
      key={user.id}
      boundary={boundary}
      compliance={compliance}
      trends={trends}
      statement={statement}
      linkableSystemIds={linkableSystemIds}
      candidates={candidates}
      prepared={prepared}
      perimeter={perimeter}
      releases={releases.map((release) => ({ id: release.id, number: release.number, createdAt: release.createdAt.toISOString(), createdBy: release.createdBy, sha256: release.sha256, systemCount: release.systemCount }))}
      canManageMembers={canManageMembers}
      canCurate={canCurateBoundaries(user)}
    />
  );
}
