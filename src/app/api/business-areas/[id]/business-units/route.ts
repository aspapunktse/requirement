import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { authorize } from "@/lib/api-authz";
import { ROLES_ALLOWED_TO_MANAGE_CATALOG } from "@/lib/catalog";
import { logChangeEvent } from "@/lib/change-events";

const placeSchema = z.object({ businessUnitId: z.string().min(1) });

/**
 * Puts a Business Unit in this Business Area. A unit is in at most one area (a single column), so a unit already in
 * another area is moved: its area is replaced, never added to. Admin only.
 */
export async function POST(request: NextRequest, ctx: RouteContext<"/api/business-areas/[id]/business-units">) {
  const auth = await authorize(request, ROLES_ALLOWED_TO_MANAGE_CATALOG);
  if ("response" in auth) return auth.response;

  const { id } = await ctx.params;
  const parsed = placeSchema.safeParse(await request.json());
  if (!parsed.success) {
    return NextResponse.json({ error: "A businessUnitId is required" }, { status: 400 });
  }

  const result = await prisma.$transaction(async (tx) => {
    const area = await tx.businessArea.findUnique({ where: { id } });
    if (!area) return { status: 404 as const, error: "Business Area not found" };
    const unit = await tx.businessUnit.findUnique({ where: { id: parsed.data.businessUnitId }, include: { businessArea: true } });
    if (!unit) return { status: 400 as const, error: "Business Unit not found" };
    if (unit.businessAreaId !== area.id) {
      await tx.businessUnit.update({ where: { id: unit.id }, data: { businessAreaId: area.id } });
      await logChangeEvent(
        null,
        "BUSINESS_AREA_CHANGED",
        unit.businessArea
          ? `Business Unit "${unit.name}" moved from Business Area "${unit.businessArea.name}" to "${area.name}"`
          : `Business Unit "${unit.name}" placed in Business Area "${area.name}"`,
        auth.user.id,
        tx,
      );
    }
    const businessUnits = await tx.businessUnit.findMany({ where: { businessAreaId: area.id }, select: { id: true, name: true }, orderBy: { name: "asc" } });
    return { status: 201 as const, businessUnits };
  });

  if ("error" in result) return NextResponse.json({ error: result.error }, { status: result.status });
  return NextResponse.json({ businessUnits: result.businessUnits }, { status: 201 });
}
