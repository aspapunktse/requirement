import { DEACTIVATED_ASSIGNEE_ERROR } from "@/lib/active-user";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { authenticate, authorize } from "@/lib/api-authz";
import { ROLES_ALLOWED_TO_MANAGE_CATALOG } from "@/lib/catalog";
import { logChangeEvent } from "@/lib/change-events";

/**
 * The Business Areas assigned to a BUSINESS_RISK_OWNER (#665). Each puts every Business Unit in it, now and later,
 * into their portfolio; that is resolved when the portfolio is read (`getAssignedScope`), nothing is copied.
 */
export async function GET(request: NextRequest, ctx: RouteContext<"/api/users/[id]/business-area-scopes">) {
  const auth = await authenticate(request);
  if ("response" in auth) return auth.response;

  const { id } = await ctx.params;
  const user = await prisma.user.findUnique({ where: { id }, include: { businessAreaScopes: { orderBy: { name: "asc" } } } });
  if (!user) {
    return NextResponse.json({ error: "User not found" }, { status: 404 });
  }

  return NextResponse.json({ businessAreas: user.businessAreaScopes });
}

const assignSchema = z.object({ businessAreaId: z.string().min(1) });

export async function POST(request: NextRequest, ctx: RouteContext<"/api/users/[id]/business-area-scopes">) {
  const auth = await authorize(request, ROLES_ALLOWED_TO_MANAGE_CATALOG);
  if ("response" in auth) return auth.response;

  const { id } = await ctx.params;
  const user = await prisma.user.findUnique({ where: { id } });
  if (!user) {
    return NextResponse.json({ error: "User not found" }, { status: 404 });
  }
  if (user.deactivatedAt) {
    return NextResponse.json({ error: DEACTIVATED_ASSIGNEE_ERROR }, { status: 400 });
  }
  if (user.role !== "BUSINESS_RISK_OWNER") {
    return NextResponse.json({ error: "Only a BUSINESS_RISK_OWNER can be assigned a Business Area" }, { status: 400 });
  }

  const parsed = assignSchema.safeParse(await request.json());
  if (!parsed.success) {
    return NextResponse.json({ error: "A businessAreaId is required" }, { status: 400 });
  }

  const businessAreas = await prisma.$transaction(async (tx) => {
    const area = await tx.businessArea.findUnique({ where: { id: parsed.data.businessAreaId }, include: { riskOwners: { where: { id: user.id }, select: { id: true } } } });
    if (!area) return null;
    if (area.riskOwners.length === 0) {
      await tx.user.update({ where: { id: user.id }, data: { businessAreaScopes: { connect: { id: area.id } } } });
      await logChangeEvent(null, "BUSINESS_AREA_CHANGED", `Business Area "${area.name}" assigned to ${user.name}`, auth.user.id, tx);
    }
    return (await tx.user.findUniqueOrThrow({ where: { id: user.id }, include: { businessAreaScopes: { orderBy: { name: "asc" } } } })).businessAreaScopes;
  });
  if (!businessAreas) {
    return NextResponse.json({ error: "Business Area not found" }, { status: 400 });
  }
  return NextResponse.json({ businessAreas }, { status: 201 });
}
