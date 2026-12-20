import { NextRequest, NextResponse } from "next/server";
import { authorize } from "@/lib/api-authz";
import { loadRiskAppetiteRollup } from "@/lib/risk-appetite-rollup";

/**
 * `GET /api/business-risk-owner/risk-appetite` (#636): the Risk appetite roll-up of the reader's portfolio, for the Business Risk Owner
 * dashboard. For each Business Unit in the portfolio, the open Risks that are rated, not rated and in breach, summed over its Systems.
 * With `?businessAreaId=` it adds that Business Area: a card per Business Unit in it and a total pooled over its Systems, each once.
 * An Admin reads every Business Unit and Business Area; a Business Risk Owner only their own portfolio and the areas assigned to them
 * (another area is 403, an unknown one 404). Read-only. See `loadRiskAppetiteRollup`.
 */
export async function GET(request: NextRequest) {
  const auth = await authorize(request, ["ADMIN", "BUSINESS_RISK_OWNER"]);
  if ("response" in auth) return auth.response;

  const businessAreaId = new URL(request.url).searchParams.get("businessAreaId") || undefined;
  const result = await loadRiskAppetiteRollup(auth.user, businessAreaId);
  if (result.kind === "area-forbidden") return NextResponse.json({ error: "Not assigned to that Business Area" }, { status: 403 });
  if (result.kind === "area-not-found") return NextResponse.json({ error: "Business Area not found" }, { status: 404 });
  return NextResponse.json(result.rollup);
}
