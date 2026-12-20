import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { authorize } from "@/lib/api-authz";
import { ROLES_ALLOWED_TO_MANAGE_CATALOG } from "@/lib/catalog";
import { logChangeEvent } from "@/lib/change-events";

/** Takes a Business Unit out of this Business Area, leaving it in none. A unit that is in another area (or none) is left alone and the request is a 404. Admin only. */
export async function DELETE(
  request: NextRequest,
  ctx: RouteContext<"/api/business-areas/[id]/business-units/[businessUnitId]">,
) {
  const auth = await authorize(request, ROLES_ALLOWED_TO_MANAGE_CATALOG);
  if ("response" in auth) return auth.response;

  const { id, businessUnitId } = await ctx.params;

  const result = await prisma.$transaction(async (tx) => {
    const area = await tx.businessArea.findUnique({ where: { id } });
    if (!area) return { status: 404 as const, error: "Business Area not found" };
    // Conditional on the unit still being in this area: a unit another Admin has moved meanwhile keeps its newer area.
    const unit = await tx.businessUnit.findUnique({ where: { id: businessUnitId }, select: { name: true } });
    const { count } = await tx.businessUnit.updateMany({ where: { id: businessUnitId, businessAreaId: area.id }, data: { businessAreaId: null } });
    if (count !== 1 || !unit) return { status: 404 as const, error: "That Business Unit is not in this Business Area" };
    await logChangeEvent(null, "BUSINESS_AREA_CHANGED", `Business Unit "${unit.name}" taken out of Business Area "${area.name}"`, auth.user.id, tx);
    const businessUnits = await tx.businessUnit.findMany({ where: { businessAreaId: area.id }, select: { id: true, name: true }, orderBy: { name: "asc" } });
    return { status: 200 as const, businessUnits };
  });

  if ("error" in result) return NextResponse.json({ error: result.error }, { status: result.status });
  return NextResponse.json({ businessUnits: result.businessUnits });
}
