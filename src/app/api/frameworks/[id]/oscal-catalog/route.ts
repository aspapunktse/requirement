import { NextRequest, NextResponse } from "next/server";
import { authenticate } from "@/lib/api-authz";
import { loadFrameworkCatalog } from "@/lib/oscal/framework-catalog";
import { jsonBytes } from "@/lib/oscal/package-zip";

/**
 * Downloads a Published Framework's OSCAL Catalog as JSON (#471): its Requirements as controls, in full text only for a
 * QUOTABLE Framework and as codes and titles for any other (licensing). Any signed-in user may download it; a Draft or unknown
 * Framework is a 404. Generated now and not stored; downloading writes no Change Event.
 */
export async function GET(request: NextRequest, ctx: RouteContext<"/api/frameworks/[id]/oscal-catalog">): Promise<NextResponse> {
  const auth = await authenticate(request);
  if ("response" in auth) return auth.response;

  const { id } = await ctx.params;
  const now = new Date();
  const result = await loadFrameworkCatalog(id, now);
  if (!result) return NextResponse.json({ error: "Framework not found" }, { status: 404 });

  const safe = (text: string) => text.replace(/[^A-Za-z0-9._-]+/g, "-").replace(/^[-.]+|[-.]+$/g, "");
  const name = [safe(result.framework.name), safe(result.framework.version)].filter(Boolean).join("-") || "framework";
  return new NextResponse(new Uint8Array(jsonBytes(result.catalog)), {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="oscal-catalog-${name}-${now.toISOString().slice(0, 10)}.json"`,
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "private, no-store",
    },
  });
}
