import { getActingUser } from "@/lib/acting-user";
import { prisma } from "@/lib/prisma";
import { READ_SNAPSHOT } from "@/lib/read-transaction";
import { canCurateBoundaries } from "@/lib/compliance-boundary";
import { loadBoundaryChoices } from "@/lib/compliance-boundary-data";
import "@/app/home/home.css";
import "../compliance-boundaries.css";
import { BoundaryForm } from "../BoundaryForm";
import { accessState } from "@/components/access/access-state";

/** "New Compliance Boundary" (#418): a Compliance Manager or an Admin, the roles `POST /api/compliance-boundaries` admits. */
export default async function NewComplianceBoundaryPage() {
  const user = await getActingUser();

  if (!user) {
    return accessState({ page: "boundary-new", state: "no-user" });
  }
  if (!canCurateBoundaries(user)) {
    return accessState({ page: "boundary-new", state: "role", user, path: "/compliance-boundaries/new" });
  }

  const choices = await prisma.$transaction((tx) => loadBoundaryChoices(tx), READ_SNAPSHOT);
  return <BoundaryForm choices={choices} />;
}
