import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { authenticate } from "@/lib/api-authz";
import { getOrganizationControl } from "@/lib/organization-implementation";
import { canEditOrganizationImplementation } from "@/lib/organization-implementation-rules";
import { listOrganizationEvidence } from "@/lib/organization-evidence";

/**
 * Removes one Evidence link from a Control's Organization Control Implementation (#576), same access as adding one (403
 * otherwise, nothing changes; 404 for a Control that isn't Organizational or Both, or a record that isn't on it). Returns the
 * remaining records.
 */
export async function DELETE(request: NextRequest, ctx: RouteContext<"/api/organization/controls/[controlId]/evidence/[evidenceId]">) {
  const auth = await authenticate(request);
  if ("response" in auth) return auth.response;

  const { controlId, evidenceId } = await ctx.params;
  const control = await getOrganizationControl(prisma, controlId);
  if (!control) return NextResponse.json({ error: "Organizational or Both Control not found" }, { status: 404 });
  if (!canEditOrganizationImplementation(auth.user, { ownerId: control.owner?.id ?? null })) {
    return NextResponse.json({ error: "Only the Control's Control Owner, a Compliance Manager or an Admin can change its Evidence" }, { status: 403 });
  }

  const now = new Date();
  const evidence = await prisma.$transaction(async (tx) => {
    const item = await tx.organizationEvidenceItem.findFirst({
      where: { id: evidenceId, implementation: { controlId } },
      select: { id: true, organizationControlImplementationId: true },
    });
    if (!item) return null;
    await tx.organizationEvidenceItem.delete({ where: { id: item.id } });
    return listOrganizationEvidence(tx, item.organizationControlImplementationId, control.evidenceValidityMonths, now);
  });
  if (!evidence) return NextResponse.json({ error: "Evidence not found" }, { status: 404 });
  return NextResponse.json({ evidence });
}
