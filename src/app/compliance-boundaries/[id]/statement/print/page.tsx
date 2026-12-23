import { getActingUser } from "@/lib/acting-user";
import { prisma } from "@/lib/prisma";
import { READ_SNAPSHOT } from "@/lib/read-transaction";
import { readOrganizationName } from "@/lib/app-settings";
import { readBoundaryStatement } from "@/lib/boundary-statement";
import { exportHeader, selectSections } from "@/lib/boundary-statement-export";
import { PrintBoundaryStatement } from "./PrintBoundaryStatement";
import { accessState } from "@/components/access/access-state";

/**
 * The Statement of Applicability of one Compliance Boundary as a document for the print dialog (#421): the whole statement, or one
 * Framework's section with `?framework=<id>`. Readable by every signed-in role, built from the same snapshot as the page. A retired
 * Boundary has no statement, and a Framework the Boundary doesn't hold is not found.
 */
export default async function BoundaryStatementPrintPage({ params, searchParams }: PageProps<"/compliance-boundaries/[id]/statement/print">) {
  const { id } = await params;
  const { framework } = await searchParams;
  const user = await getActingUser();
  if (!user) return accessState({ page: "compliance-boundaries", state: "no-user" });

  const frameworkId = typeof framework === "string" ? framework : null;
  const loaded = await prisma.$transaction(async (tx) => ({ statement: await readBoundaryStatement(id, user, tx), organizationName: await readOrganizationName(tx) }), READ_SNAPSHOT);
  const { statement, organizationName } = loaded;
  const sections = statement && !statement.boundary.retired ? selectSections(statement, frameworkId) : null;
  if (!statement || !sections) {
    const path = `/compliance-boundaries/${id}/statement/print`;
    const back = statement ? { href: `/compliance-boundaries/${id}/statement`, label: "The statement" } : { href: "/compliance-boundaries", label: "Compliance Boundaries" };
    if (!statement) return accessState({ page: "compliance-boundaries", state: "missing", user, path, thing: "Compliance Boundary", back });
    if (statement.boundary.retired)
      return accessState({ page: "compliance-boundaries", state: "closed", user, path, title: "No Statement of Applicability", text: "A retired Compliance Boundary has no Statement of Applicability.", back });
    return accessState({ page: "compliance-boundaries", state: "missing", user, path, thing: "Framework", text: "This Compliance Boundary doesn't hold that Framework.", back });
  }
  const header = exportHeader(statement, sections, frameworkId === null, new Date());
  return <PrintBoundaryStatement header={header} sections={sections} organizationName={organizationName} generatedByName={user.name} />;
}
