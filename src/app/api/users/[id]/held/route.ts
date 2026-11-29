import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { authorize } from "@/lib/api-authz";
import { loadUserHeld } from "@/lib/user-deactivation";

/** What a User holds that would need a new owner if they left (#365), for the deactivation dialog. Admin only, read-only. */
export async function GET(request: NextRequest, ctx: RouteContext<"/api/users/[id]/held">) {
  const auth = await authorize(request, ["ADMIN"]);
  if ("response" in auth) return auth.response;

  const { id } = await ctx.params;
  if (!(await prisma.user.findUnique({ where: { id }, select: { id: true } }))) return NextResponse.json({ error: "User not found" }, { status: 404 });
  const [held, reviewGroups] = await Promise.all([
    loadUserHeld(prisma, id),
    prisma.reviewGroup.findMany({ where: { members: { some: { id } } }, select: { id: true, name: true }, orderBy: { name: "asc" } }),
  ]);
  return NextResponse.json({ held, reviewGroups });
}
