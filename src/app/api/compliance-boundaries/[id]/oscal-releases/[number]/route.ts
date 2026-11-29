import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { authenticate } from "@/lib/api-authz";
import { canManageBoundaryMembers, DOWNLOAD_RELEASE_FORBIDDEN_MESSAGE, NOT_FOUND_MESSAGE } from "@/lib/compliance-boundary";
import { boundaryReleaseFileName } from "@/lib/oscal/boundary-package";

/**
 * Downloads one stored Boundary release (#470): the exact bytes that were stored, never rebuilt, so they match the manifest inside
 * and the SHA-256 the list shows. A release holds the full plans of every counted System, so only the roles that may make one may
 * download one: the Boundary Owner, a Compliance Manager or an Admin (403 and no bytes for anyone else, a retired Boundary
 * included). 404 for an unknown Boundary or a release number it doesn't have (and for a number that isn't a positive integer).
 * There is deliberately no PATCH, PUT or DELETE.
 */
export async function GET(request: NextRequest, ctx: RouteContext<"/api/compliance-boundaries/[id]/oscal-releases/[number]">): Promise<NextResponse> {
  const auth = await authenticate(request);
  if ("response" in auth) return auth.response;
  const { id, number: raw } = await ctx.params;
  const boundary = await prisma.complianceBoundary.findUnique({ where: { id }, select: { name: true, boundaryOwnerId: true } });
  if (!boundary) return NextResponse.json({ error: NOT_FOUND_MESSAGE }, { status: 404 });
  if (!canManageBoundaryMembers(auth.user, boundary)) return NextResponse.json({ error: DOWNLOAD_RELEASE_FORBIDDEN_MESSAGE }, { status: 403 });
  const number = /^[1-9]\d{0,8}$/.test(raw) ? Number(raw) : null;
  const release = number === null ? null : await prisma.boundaryRelease.findUnique({ where: { boundaryId_number: { boundaryId: id, number } }, select: { data: true, createdAt: true, number: true } });
  if (!release) return NextResponse.json({ error: "Release not found" }, { status: 404 });
  return new NextResponse(new Uint8Array(release.data), {
    headers: {
      "Content-Type": "application/zip",
      "Content-Length": String(release.data.length),
      "Content-Disposition": `attachment; filename="${boundaryReleaseFileName(boundary.name, release.createdAt, release.number)}"`,
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "private, no-store",
    },
  });
}
