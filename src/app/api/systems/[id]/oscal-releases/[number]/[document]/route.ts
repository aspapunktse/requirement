import { NextRequest, NextResponse } from "next/server";
import { authenticate } from "@/lib/api-authz";
import { getVisibleSystem } from "@/lib/system-visibility";
import { prisma } from "@/lib/prisma";
import { releaseDocument } from "@/lib/oscal/releases";

/**
 * Serves one document of a stored OSCAL Release (#465) as JSON by URL, e.g. `.../oscal-releases/2/ssp.json`: the bytes in the
 * stored zip, never rebuilt, so their SHA-256 is the one in the release's manifest. Same access as the zip download: whoever
 * may see the System; 404 for an invisible System, a bad number, an unknown release, a name that isn't a document name, or a
 * document this release doesn't hold. Read-only: Next answers PATCH, PUT and DELETE with 405.
 */
export async function GET(request: NextRequest, ctx: RouteContext<"/api/systems/[id]/oscal-releases/[number]/[document]">): Promise<NextResponse> {
  const auth = await authenticate(request);
  if ("response" in auth) return auth.response;
  const { id, number: raw, document } = await ctx.params;
  const system = await getVisibleSystem(auth.user, id);
  if (!system) return NextResponse.json({ error: "System not found" }, { status: 404 });
  const number = /^[1-9]\d{0,8}$/.test(raw) ? Number(raw) : null;
  const release = number === null ? null : await prisma.oscalRelease.findUnique({ where: { systemId_number: { systemId: id, number } }, select: { data: true } });
  if (!release) return NextResponse.json({ error: "Release not found" }, { status: 404 });
  const bytes = releaseDocument(new Uint8Array(release.data), document);
  if (!bytes) return NextResponse.json({ error: "Document not found" }, { status: 404 });
  return new NextResponse(new Uint8Array(bytes), {
    headers: {
      "Content-Type": "application/json",
      "Content-Length": String(bytes.length),
      "Content-Disposition": `inline; filename="${document}"`,
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "private, no-store",
    },
  });
}
