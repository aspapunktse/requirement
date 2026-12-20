import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { authorize } from "@/lib/api-authz";
import { ROLES_ALLOWED_TO_MANAGE_CATALOG } from "@/lib/catalog";
import { logChangeEvent } from "@/lib/change-events";

const updateBusinessAreaSchema = z
  .object({
    name: z.string().trim().min(1).optional(),
    description: z.string().nullable().optional(),
  })
  .refine((data) => data.name !== undefined || data.description !== undefined, {
    message: "Provide at least one of name or description to update",
  });

export async function PATCH(request: NextRequest, ctx: RouteContext<"/api/business-areas/[id]">) {
  const auth = await authorize(request, ROLES_ALLOWED_TO_MANAGE_CATALOG);
  if ("response" in auth) return auth.response;

  const { id } = await ctx.params;
  const parsed = updateBusinessAreaSchema.safeParse(await request.json());
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid update" }, { status: 400 });
  }

  try {
    const businessArea = await prisma.$transaction(async (tx) => {
      const before = await tx.businessArea.findUniqueOrThrow({ where: { id } });
      const updated = await tx.businessArea.update({
        where: { id },
        data: parsed.data,
        include: { businessUnits: { select: { id: true, name: true } } },
      });
      const detail =
        updated.name !== before.name
          ? `Business Area "${before.name}" renamed to "${updated.name}"`
          : `Business Area "${updated.name}" description changed`;
      await logChangeEvent(null, "BUSINESS_AREA_CHANGED", detail, auth.user.id, tx);
      return updated;
    });
    return NextResponse.json({ businessArea });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError) {
      if (error.code === "P2025") {
        return NextResponse.json({ error: "Business Area not found" }, { status: 404 });
      }
      if (error.code === "P2002") {
        return NextResponse.json({ error: "A Business Area with that name already exists" }, { status: 409 });
      }
    }
    throw error;
  }
}

/**
 * Removes a Business Area. Its Business Units stay, in no area (`ON DELETE SET NULL`), and a Business Risk Owner's
 * direct Business Unit assignments are kept; only the area's own assignments go with it.
 */
export async function DELETE(request: NextRequest, ctx: RouteContext<"/api/business-areas/[id]">) {
  const auth = await authorize(request, ROLES_ALLOWED_TO_MANAGE_CATALOG);
  if ("response" in auth) return auth.response;

  const { id } = await ctx.params;

  try {
    await prisma.$transaction(async (tx) => {
      const area = await tx.businessArea.findUniqueOrThrow({ where: { id }, include: { _count: { select: { businessUnits: true } } } });
      await tx.businessArea.delete({ where: { id } });
      await logChangeEvent(
        null,
        "BUSINESS_AREA_CHANGED",
        `Business Area "${area.name}" removed (${area._count.businessUnits} Business Unit${area._count.businessUnits === 1 ? "" : "s"} left in no area)`,
        auth.user.id,
        tx,
      );
    });
    return new NextResponse(null, { status: 204 });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2025") {
      return NextResponse.json({ error: "Business Area not found" }, { status: 404 });
    }
    throw error;
  }
}
