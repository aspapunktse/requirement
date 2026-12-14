import { NextRequest, NextResponse } from "next/server";
import { authorize } from "@/lib/api-authz";
import { loadLegacyReport } from "@/lib/legacy-vendors";

/**
 * The unresolved legacy vendor rows (#562), grouped by normalized name with spelling variants, URL conflicts and the existing
 * Vendors each group may be. Admins and Compliance Managers only: other roles get 401 or 403.
 */
export async function GET(request: NextRequest) {
  const auth = await authorize(request, ["ADMIN", "COMPLIANCE_MANAGER"]);
  if ("response" in auth) return auth.response;
  return NextResponse.json(await loadLegacyReport());
}
