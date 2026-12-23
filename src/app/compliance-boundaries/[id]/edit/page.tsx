import { getActingUser } from "@/lib/acting-user";
import { prisma } from "@/lib/prisma";
import { READ_SNAPSHOT } from "@/lib/read-transaction";
import { canCurateBoundaries } from "@/lib/compliance-boundary";
import { getBoundary, loadBoundaryChoices } from "@/lib/compliance-boundary-data";
import "@/app/home/home.css";
import "../../compliance-boundaries.css";
import { BoundaryForm } from "../../BoundaryForm";
import { accessState } from "@/components/access/access-state";

/** Edit a Compliance Boundary's name, description, Business Unit, Frameworks and Boundary Owner (#418): a Compliance Manager or an Admin. */
export default async function EditComplianceBoundaryPage({ params }: PageProps<"/compliance-boundaries/[id]/edit">) {
  const { id } = await params;
  const user = await getActingUser();

  if (!user) {
    return accessState({ page: "boundary-edit", state: "no-user" });
  }
  if (!canCurateBoundaries(user)) {
    return accessState({ page: "boundary-edit", state: "role", user, path: `/compliance-boundaries/${id}/edit` });
  }

  const { boundary, choices } = await prisma.$transaction(async (tx) => ({ boundary: await getBoundary(id, tx), choices: await loadBoundaryChoices(tx) }), READ_SNAPSHOT);
  if (!boundary) return accessState({ page: "boundary-edit", state: "missing", user, path: `/compliance-boundaries/${id}/edit`, thing: "Compliance Boundary", back: { href: "/compliance-boundaries", label: "Compliance Boundaries" } });
  if (boundary.retirement) return accessState({ page: "boundary-edit", state: "closed", user, path: `/compliance-boundaries/${id}/edit`, title: "This Compliance Boundary is retired", text: "This Compliance Boundary is retired and can no longer be edited.", askRoles: "nobody", back: { href: `/compliance-boundaries/${id}`, label: "The Compliance Boundary" } });

  return <BoundaryForm key={boundary.id} choices={choices} boundary={boundary} />;
}
