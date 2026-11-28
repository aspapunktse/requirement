import { NextRequest, NextResponse } from "next/server";
import { authenticate } from "@/lib/api-authz";
import { loadMappingCollection } from "@/lib/oscal/mapping-collection";
import { jsonBytes } from "@/lib/oscal/package-zip";

/**
 * Downloads a Published Framework's OSCAL Mapping Collection as JSON (#472): the Control Mappings its Framework Owner signed off,
 * from the Control Library's Catalog to the Framework's Catalog (#471). Mappings added or changed since the sign-off are left out.
 * Any signed-in user may download it, as for the Catalogs; a Draft or unknown Framework is a 404, and one with no
 * reviewed mapping a 409 (there is nothing to export yet). Generated now and not stored; downloading writes no Change Event.
 */
export async function GET(request: NextRequest, ctx: RouteContext<"/api/frameworks/[id]/oscal-mapping-collection">): Promise<NextResponse> {
  const auth = await authenticate(request);
  if ("response" in auth) return auth.response;

  const { id } = await ctx.params;
  const now = new Date();
  const result = await loadMappingCollection(id, now);
  if (!result.found) return NextResponse.json({ error: "Framework not found" }, { status: 404 });
  if (!result.collection) {
    return NextResponse.json({ error: "No Control Mapping of this Framework has been signed off by its owner yet" }, { status: 409 });
  }

  const safe = (text: string) => text.replace(/[^A-Za-z0-9._-]+/g, "-").replace(/^[-.]+|[-.]+$/g, "");
  const name = [safe(result.framework.name), safe(result.framework.version)].filter(Boolean).join("-") || "framework";
  return new NextResponse(new Uint8Array(jsonBytes(result.collection)), {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="oscal-mapping-collection-${name}-${now.toISOString().slice(0, 10)}.json"`,
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "private, no-store",
    },
  });
}
