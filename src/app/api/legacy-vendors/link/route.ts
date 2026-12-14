import { NextRequest, NextResponse } from "next/server";
import { authorize } from "@/lib/api-authz";
import { linkLegacySystems } from "@/lib/legacy-vendors";
import { canCurateVendors, legacyLinkSchema } from "@/lib/vendor-rules";

/**
 * Links unresolved legacy Systems to one Vendor, all or none (#562): an existing active Vendor (`vendorId`) or a new one made
 * from legacy values (`create`; a name that resembles an existing Vendor is a 409 with the matches until `createAnyway` is true).
 * Admins and Compliance Managers only. A System that is missing or already linked, or a missing or retired Vendor, refuses the
 * whole request and writes nothing.
 */
export async function POST(request: NextRequest) {
  const auth = await authorize(request, ["ADMIN", "COMPLIANCE_MANAGER"]);
  if ("response" in auth) return auth.response;
  if (!canCurateVendors(auth.user)) return NextResponse.json({ error: "Only an Admin or Compliance Manager can link legacy vendors" }, { status: 403 });

  const parsed = legacyLinkSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Invalid request" }, { status: 400 });

  const { systemIds, vendorId, create } = parsed.data;
  const result = await linkLegacySystems(auth.user, systemIds, vendorId !== undefined ? { vendorId } : { create: create! });
  if ("error" in result) {
    return NextResponse.json(result.matches ? { error: result.error, matches: result.matches } : { error: result.error }, { status: result.status });
  }
  return NextResponse.json({ vendor: result.vendor, linked: result.linked }, { status: result.status });
}
