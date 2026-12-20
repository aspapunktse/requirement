import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { authorize } from "@/lib/api-authz";
import { ROLES_ALLOWED_TO_MANAGE_CATALOG } from "@/lib/catalog";
import { logChangeEvent } from "@/lib/change-events";

export async function DELETE(
  request: NextRequest,
  ctx: RouteContext<"/api/users/[id]/business-area-scopes/[businessAreaId]">,
) {
  const auth = await authorize(request, ROLES_ALLOWED_TO_MANAGE_CATALOG);
  if ("response" in auth) return auth.response;

  const { id, businessAreaId } = await ctx.params;
  const user = await prisma.user.findUnique({ where: { id } });
  if (!user) {
    return NextResponse.json({ error: "User not found" }, { status: 404 });
  }

  const businessAreas = await prisma.$transaction(async (tx) => {
    const assigned = await tx.businessArea.findFirst({ where: { id: businessAreaId, riskOwners: { some: { id: user.id } } } });
    if (assigned) {
      await tx.user.update({ where: { id: user.id }, data: { businessAreaScopes: { disconnect: { id: businessAreaId } } } });
      await logChangeEvent(null, "BUSINESS_AREA_CHANGED", `Business Area "${assigned.name}" no longer assigned to ${user.name}`, auth.user.id, tx);
    }
    return (await tx.user.findUniqueOrThrow({ where: { id: user.id }, include: { businessAreaScopes: { orderBy: { name: "asc" } } } })).businessAreaScopes;
  });
  return NextResponse.json({ businessAreas });
}
