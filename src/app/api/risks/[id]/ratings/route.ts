import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { authorize } from "@/lib/api-authz";
import { ROLES_ALLOWED_TO_MANAGE_RISK_STATUS, ROLES_ALLOWED_TO_READ_ORGANIZATION_RISKS } from "@/lib/risk-roles";
import { loadRatingPanel, recordRiskRating } from "@/lib/risk-ratings";
import { ratingBodySchema, ratingRuleError } from "@/lib/risk-rating-rules";

/** `GET`: an Organization Risk's rating history, newest first. Read by the people who read Organization Risks. */
export async function GET(request: NextRequest, ctx: RouteContext<"/api/risks/[id]/ratings">) {
  const auth = await authorize(request, [...ROLES_ALLOWED_TO_READ_ORGANIZATION_RISKS]);
  if ("response" in auth) return auth.response;

  const { id } = await ctx.params;
  const risk = await prisma.risk.findFirst({ where: { id, systemId: null }, select: { id: true } });
  if (!risk) return NextResponse.json({ error: "Risk not found" }, { status: 404 });
  return NextResponse.json(await loadRatingPanel(prisma, risk.id, null));
}

/**
 * `POST`: record a rating of an Organization Risk (#634), under the rules of the System Risk route; its mitigating Controls must be
 * Organizational Controls. A Risk Owner or an Admin may rate it; everyone else gets 401/403 and nothing changes. A Risk that
 * belongs to a System is 404 here: it is rated through its System.
 */
export async function POST(request: NextRequest, ctx: RouteContext<"/api/risks/[id]/ratings">) {
  const auth = await authorize(request, [...ROLES_ALLOWED_TO_MANAGE_RISK_STATUS]);
  if ("response" in auth) return auth.response;

  const { id } = await ctx.params;
  const parsed = ratingBodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Invalid rating" }, { status: 400 });
  const ruleError = ratingRuleError(parsed.data);
  if (ruleError) return NextResponse.json({ error: ruleError }, { status: 400 });

  const result = await prisma.$transaction((tx) => recordRiskRating(tx, { riskId: id, system: null, actorId: auth.user.id, body: parsed.data }), {
    timeout: 30_000,
    maxWait: 30_000,
  });
  if (result.kind === "not-found") return NextResponse.json({ error: "Risk not found" }, { status: 404 });
  if (result.kind === "bad-controls") return NextResponse.json({ error: result.error }, { status: 400 });
  if (result.kind === "no-rubric") return NextResponse.json({ error: "No risk rubric is set up" }, { status: 500 });
  return NextResponse.json({ rating: result.rating }, { status: 201 });
}
