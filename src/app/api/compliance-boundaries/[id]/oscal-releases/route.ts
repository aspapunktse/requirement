import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { authenticate } from "@/lib/api-authz";
import { canManageBoundaryMembers, MAKE_RELEASE_FORBIDDEN_MESSAGE, NOT_FOUND_MESSAGE, RETIRED_REFUSAL } from "@/lib/compliance-boundary";
import { createBoundaryRelease, listBoundaryReleases } from "@/lib/oscal/boundary-releases";

type Ctx = RouteContext<"/api/compliance-boundaries/[id]/oscal-releases">;

/**
 * Lists a Compliance Boundary's releases, newest first (#470), as metadata only (number, date, made by, SHA-256; never the bytes).
 * Every signed-in role may list them, as they read the Boundary (ADR 0016); 404 for an unknown Boundary. `canCreate` says whether
 * the acting user may make one now (the Boundary Owner, a Compliance Manager or an Admin, on a Boundary that isn't retired), and
 * `canDownload` whether they may download one (the same three roles, retired or not), so the page can show or hide its button and links.
 */
export async function GET(request: NextRequest, ctx: Ctx): Promise<NextResponse> {
  const auth = await authenticate(request);
  if ("response" in auth) return auth.response;
  const { id } = await ctx.params;
  const boundary = await prisma.complianceBoundary.findUnique({ where: { id }, select: { boundaryOwnerId: true, retiredAt: true } });
  if (!boundary) return NextResponse.json({ error: NOT_FOUND_MESSAGE }, { status: 404 });
  const releases = await listBoundaryReleases(id);
  const allowed = canManageBoundaryMembers(auth.user, boundary);
  return NextResponse.json({ releases, canCreate: boundary.retiredAt === null && allowed, canDownload: allowed });
}

/**
 * Makes the Boundary's next release by hand (#470): the Boundary Owner, a Compliance Manager or an Admin (403 for anyone else,
 * nothing changes). It first cuts a new OSCAL Release of every counted System, all in one transaction with the Boundary release.
 * The body is ignored. 201 with the summary; 404 for an unknown Boundary; 409 for a retired Boundary, one with no counted System,
 * or a System that closed meanwhile.
 */
export async function POST(request: NextRequest, ctx: Ctx): Promise<NextResponse> {
  const auth = await authenticate(request);
  if ("response" in auth) return auth.response;
  const { id } = await ctx.params;
  const result = await createBoundaryRelease(id, auth.user.id);
  switch (result.kind) {
    case "not-found":
      return NextResponse.json({ error: NOT_FOUND_MESSAGE }, { status: 404 });
    case "forbidden":
      return NextResponse.json({ error: MAKE_RELEASE_FORBIDDEN_MESSAGE }, { status: 403 });
    case "retired":
      return NextResponse.json({ error: RETIRED_REFUSAL }, { status: 409 });
    case "no-systems":
      return NextResponse.json({ error: "This Compliance Boundary has no counted System (one with an ATO or Onboarded), so there is nothing to release." }, { status: 409 });
    case "changed":
      return NextResponse.json({ error: "A System in this Compliance Boundary changed while the release was made. Nothing was stored; try again." }, { status: 409 });
    case "ok":
      return NextResponse.json({ release: result.release }, { status: 201 });
  }
}
