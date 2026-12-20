import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { authenticate } from "@/lib/api-authz";
import { getVisibleSystem } from "@/lib/system-visibility";
import { canLogRisk } from "@/lib/risks";
import { refuseIfSystemClosed } from "@/lib/system-closed";
import { loadRatingPanel, recordRiskRating } from "@/lib/risk-ratings";
import { ratingBodySchema, ratingRuleError } from "@/lib/risk-rating-rules";

/** `GET`: the Risk's rating history, newest first (the first is the current rating; empty for a legacy Risk), the current rubric and the Controls that may be picked as mitigating. Anyone who can see the System. */
export async function GET(request: NextRequest, ctx: RouteContext<"/api/systems/[id]/risks/[riskId]/ratings">) {
  const auth = await authenticate(request);
  if ("response" in auth) return auth.response;

  const { id, riskId } = await ctx.params;
  const system = await getVisibleSystem(auth.user, id);
  if (!system) return NextResponse.json({ error: "System not found" }, { status: 404 });

  const risk = await prisma.risk.findFirst({ where: { id: riskId, systemId: system.id }, select: { id: true } });
  if (!risk) return NextResponse.json({ error: "Risk not found" }, { status: 404 });
  return NextResponse.json(await loadRatingPanel(prisma, risk.id, system));
}

/**
 * `POST`: record an inherent and residual rating of a System Risk against the current rubric version, with its mitigating Controls
 * (which must apply to the System) and a dated treatment decision (#634). The people who may log a Risk on the System may rate it: an
 * Admin, a Risk Owner, or the System's owner. A Risk Facilitator, a Business Risk Owner and anyone else get 403 and nothing changes.
 */
export async function POST(request: NextRequest, ctx: RouteContext<"/api/systems/[id]/risks/[riskId]/ratings">) {
  const auth = await authenticate(request);
  if ("response" in auth) return auth.response;

  const { id, riskId } = await ctx.params;
  const system = await getVisibleSystem(auth.user, id);
  if (!system) return NextResponse.json({ error: "System not found" }, { status: 404 });

  if (!canLogRisk(auth.user, system)) {
    return NextResponse.json({ error: "Only the System's owner, a Risk Owner, or an Admin can rate a Risk" }, { status: 403 });
  }
  const closed = await refuseIfSystemClosed(id);
  if (closed) return closed;

  const parsed = ratingBodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Invalid rating" }, { status: 400 });
  const ruleError = ratingRuleError(parsed.data);
  if (ruleError) return NextResponse.json({ error: ruleError }, { status: 400 });

  const result = await prisma.$transaction((tx) => recordRiskRating(tx, { riskId, system, actorId: auth.user.id, body: parsed.data }), {
    timeout: 30_000,
    maxWait: 30_000,
  });
  if (result.kind === "not-found") return NextResponse.json({ error: "Risk not found" }, { status: 404 });
  if (result.kind === "bad-controls") return NextResponse.json({ error: result.error }, { status: 400 });
  if (result.kind === "no-rubric") return NextResponse.json({ error: "No risk rubric is set up" }, { status: 500 });
  return NextResponse.json({ rating: result.rating }, { status: 201 });
}
