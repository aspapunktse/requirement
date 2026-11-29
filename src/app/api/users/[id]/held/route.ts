import { NextRequest, NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { authorize } from "@/lib/api-authz";
import { loadUserHeld } from "@/lib/user-deactivation";

/** What a User holds that would need a new owner if they left (#365), for the deactivation dialog. Admin only, read-only. */
export async function GET(request: NextRequest, ctx: RouteContext<"/api/users/[id]/held">) {
  const auth = await authorize(request, ["ADMIN"]);
  if ("response" in auth) return auth.response;

  const { id } = await ctx.params;
  const result = await prisma.$transaction(
    async (tx) => {
      if (!(await tx.user.findUnique({ where: { id }, select: { id: true } }))) return null;
      const held = await loadUserHeld(tx, id);
      const reviewGroups = await tx.reviewGroup.findMany({ where: { members: { some: { id } } }, select: { id: true, name: true }, orderBy: { name: "asc" } });
      return { held, reviewGroups };
    },
    { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead },
  );
  if (!result) return NextResponse.json({ error: "User not found" }, { status: 404 });
  return NextResponse.json(result);
}
