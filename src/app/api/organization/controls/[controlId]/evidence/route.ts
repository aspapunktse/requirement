import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { authenticate } from "@/lib/api-authz";
import { getOrganizationControl } from "@/lib/organization-implementation";
import { canEditOrganizationImplementation } from "@/lib/organization-implementation-rules";
import { addOrganizationEvidenceSchema, FUTURE_SLACK_MS, listOrganizationEvidence } from "@/lib/organization-evidence";

type Ctx = RouteContext<"/api/organization/controls/[controlId]/evidence">;

/**
 * Adds one Evidence link to a Control's Organization Control Implementation (#576). Who may: whoever may edit that
 * implementation today (its Control Owner, a Compliance Manager or an Admin; an Internal Auditor never), 403 otherwise with
 * nothing changed; 404 for a Control that isn't Organizational or Both. Creates the implementation row (Not Started) on the first
 * Evidence, like the first edit does. Writes no Change Event and changes no status. Returns `{ evidence }`: the implementation's records.
 */
export async function POST(request: NextRequest, ctx: Ctx) {
  const auth = await authenticate(request);
  if ("response" in auth) return auth.response;

  const { controlId } = await ctx.params;
  const control = await getOrganizationControl(prisma, controlId);
  if (!control) return NextResponse.json({ error: "Organizational or Both Control not found" }, { status: 404 });
  if (!canEditOrganizationImplementation(auth.user, { ownerId: control.owner?.id ?? null })) {
    return NextResponse.json({ error: "Only the Control's Control Owner, a Compliance Manager or an Admin can change its Evidence" }, { status: 403 });
  }

  const parsed = addOrganizationEvidenceSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Invalid evidence" }, { status: 400 });
  const body = parsed.data;
  const now = new Date();
  const collectedAt = body.collectedAt ?? now;
  if (collectedAt.getTime() > now.getTime() + FUTURE_SLACK_MS) {
    return NextResponse.json({ error: "The collected date can't be in the future" }, { status: 400 });
  }
  if (body.expiresAt && body.expiresAt.getTime() <= collectedAt.getTime()) {
    return NextResponse.json({ error: "The expiry date must be after the collected date" }, { status: 400 });
  }

  const evidence = await prisma.$transaction(async (tx) => {
    const implementation = await tx.organizationControlImplementation.upsert({
      where: { controlId },
      create: { controlId },
      update: {},
      select: { id: true },
    });
    await tx.organizationEvidenceItem.create({
      data: {
        organizationControlImplementationId: implementation.id,
        url: body.url,
        title: body.title || null,
        description: body.description || null,
        collectedAt,
        expiresAt: body.expiresAt ?? null,
        createdById: auth.user.id,
      },
    });
    return listOrganizationEvidence(tx, implementation.id, control.evidenceValidityMonths, now);
  });
  return NextResponse.json({ evidence }, { status: 201 });
}
