import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { authenticate } from "@/lib/api-authz";
import { canSignOffMappings } from "@/lib/frameworks";
import { signOffMappingCollection } from "@/lib/mapping-review";

/**
 * The Framework Owner signs off the Framework's Mapping Collection (#472): every Control Mapping as it is now becomes reviewed
 * and will be exported in the OSCAL Mapping Collection; mappings changed or added later are unreviewed until the next sign-off.
 * Signing off again is allowed and re-reviews whatever changed. Only the Framework's owner may (`canSignOffMappings`): not a
 * Compliance Manager or an Admin who is not the owner, and not on a Draft Framework (its catalog does not exist yet). The route
 * changes nothing when it refuses. One System-less Change Event is written in the same transaction.
 */
export async function POST(request: NextRequest, ctx: RouteContext<"/api/frameworks/[id]/mapping-sign-off">) {
  const auth = await authenticate(request);
  if ("response" in auth) return auth.response;

  const { id } = await ctx.params;
  const framework = await prisma.framework.findUnique({ where: { id }, select: { id: true, name: true, version: true, status: true, ownerId: true } });
  if (!framework) return NextResponse.json({ error: "Framework not found" }, { status: 404 });
  if (!canSignOffMappings(auth.user, framework)) {
    return NextResponse.json({ error: "Only this Framework's owner can sign off its Mapping Collection" }, { status: 403 });
  }
  if (framework.status !== "PUBLISHED") {
    return NextResponse.json({ error: "A Draft Framework's mappings can't be signed off until it is published" }, { status: 409 });
  }

  const signed = await prisma.$transaction((tx) => signOffMappingCollection(tx, framework, auth.user.id, new Date()), { timeout: 30_000, maxWait: 10_000 });
  if (signed === 0) return NextResponse.json({ error: "This Framework has no Control Mappings to sign off" }, { status: 409 });
  return NextResponse.json({ signedOff: signed });
}
