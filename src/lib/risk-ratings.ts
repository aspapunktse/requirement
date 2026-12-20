/**
 * Rating a Risk (#634, #554 slice 1). A rating is a new append-only `RiskRating` row (the rows are the Risk's rating history), written
 * with its Change Event in the caller's transaction. Everything here takes the transaction client; nothing uses the global one.
 * A Risk with no rating row is a legacy assessment: it keeps its `severity` and `likelihood`, and nothing here changes them.
 */
import type { Prisma, PrismaClient } from "@prisma/client";
import { logChangeEvent } from "@/lib/change-events";
import { getApplicableControl, getApplicableControls, type SystemClassification } from "@/lib/control-assessments";
import { isCompleteRating, ratingScore, type RatingBody } from "@/lib/risk-rating-rules";
import { breachOf, readRiskAppetiteThreshold } from "@/lib/risk-appetite";
import { toCalendarDate } from "@/lib/calendar-date";

export { isCompleteRating } from "@/lib/risk-rating-rules";

/** The newest rubric version: the one a new rating is made against. */
export function getCurrentRubric(db: Pick<Prisma.TransactionClient, "riskRubric">) {
  return db.riskRubric.findFirst({ orderBy: { version: "desc" }, include: { levels: { orderBy: [{ axis: "asc" }, { level: "asc" }] } } });
}

export const RATING_INCLUDE = {
  controls: { select: { controlId: true, controlCode: true }, orderBy: { controlCode: "asc" } },
  rubric: { select: { id: true, version: true } },
  actor: { select: { id: true, name: true } },
} as const satisfies Prisma.RiskRatingInclude;

/** A Risk's ratings, newest first: its rating history. The first is the current one. */
export function listRiskRatings(db: Pick<Prisma.TransactionClient, "riskRating">, riskId: string) {
  return db.riskRating.findMany({ where: { riskId }, include: RATING_INCLUDE, orderBy: [{ ratedAt: "desc" }, { id: "desc" }] });
}

export type RecordRatingResult =
  | { kind: "ok"; rating: Awaited<ReturnType<typeof listRiskRatings>>[number] }
  | { kind: "not-found" }
  | { kind: "bad-controls"; error: string }
  | { kind: "no-rubric" };

/**
 * Records one rating of Risk `riskId`. `system` is the Risk's System (its classification decides which Controls apply), or null for
 * an Organization Risk, whose mitigating Controls must be Organizational (applicability Organizational or Both). The caller has
 * already checked who may rate and validated the body with `ratingBodySchema` and `ratingRuleError`.
 */
export async function recordRiskRating(
  tx: Prisma.TransactionClient,
  input: { riskId: string; system: (SystemClassification & { id: string }) | null; actorId: string; body: RatingBody },
): Promise<RecordRatingResult> {
  const { riskId, system, actorId, body } = input;
  // Serialise with a concurrent write to this Risk, as the status routes do (ADR 0019).
  await tx.$queryRaw`SELECT "id" FROM "Risk" WHERE "id" = ${riskId} FOR UPDATE`;
  const risk = await tx.risk.findFirst({ where: { id: riskId, systemId: system ? system.id : null }, select: { id: true, title: true } });
  if (!risk) return { kind: "not-found" };

  const rubric = await getCurrentRubric(tx);
  if (!rubric) return { kind: "no-rubric" };

  const controlIds = [...new Set(body.controlIds)];
  let controls: { id: string; code: string }[];
  if (system) {
    const found = await Promise.all(controlIds.map((id) => getApplicableControl(system, id, tx)));
    if (found.some((control) => control === null)) {
      return { kind: "bad-controls", error: "A mitigating Control must apply to the Risk's System" };
    }
    controls = found.flatMap((control) => (control ? [{ id: control.id, code: control.code }] : []));
  } else {
    controls = await tx.control.findMany({
      where: { id: { in: controlIds }, applicability: { in: ["ORGANIZATIONAL", "BOTH"] } },
      select: { id: true, code: true },
    });
    if (controls.length !== controlIds.length) {
      return { kind: "bad-controls", error: "A mitigating Control on an Organization Risk must be an Organizational Control" };
    }
  }

  const created = await tx.riskRating.create({
    data: {
      riskId,
      rubricId: rubric.id,
      inherentLikelihood: body.inherentLikelihood,
      inherentImpact: body.inherentImpact,
      residualLikelihood: body.residualLikelihood ?? null,
      residualImpact: body.residualImpact ?? null,
      treatment: body.treatment ?? null,
      treatmentDecidedOn: body.treatmentDecidedOn ? toCalendarDate(body.treatmentDecidedOn) : null,
      actorId,
      controls: { create: controls.map((control) => ({ controlId: control.id, controlCode: control.code })) },
    },
    include: RATING_INCLUDE,
  });

  const inherent = ratingScore(body.inherentLikelihood, body.inherentImpact);
  const residual =
    body.residualLikelihood !== undefined && body.residualImpact !== undefined
      ? `residual ${ratingScore(body.residualLikelihood, body.residualImpact)}`
      : "no residual rating yet";
  await logChangeEvent(
    system ? system.id : null,
    "RISK_RATED",
    `${system ? "Risk" : "Organization Risk"} "${risk.title}" rated against rubric version ${rubric.version}: inherent ${inherent}, ${residual}`,
    actorId,
    tx,
  );
  return { kind: "ok", rating: created };
}

/** The Controls that may be named as mitigating on a Risk: those applicable to its System, or the Organizational Controls for an Organization Risk. */
export async function listMitigatingControlOptions(
  db: Pick<Prisma.TransactionClient, "control">,
  system: (SystemClassification & { id: string }) | null,
): Promise<{ id: string; code: string; title: string }[]> {
  const controls = system
    ? await getApplicableControls(system, {}, db)
    : await db.control.findMany({ where: { applicability: { in: ["ORGANIZATIONAL", "BOTH"] } }, orderBy: { code: "asc" } });
  return controls.map((control) => ({ id: control.id, code: control.code, title: control.title }));
}

/**
 * What the rating panel reads: the history (newest first), the current rubric and the Controls that may be picked. Every read is on
 * one RepeatableRead snapshot, with the transaction client throughout, so a concurrent rating or Control change can't split them.
 */
export function loadRatingPanel(client: Pick<PrismaClient, "$transaction">, riskId: string, system: (SystemClassification & { id: string }) | null) {
  return client.$transaction(
    async (tx) => {
      const ratings = await listRiskRatings(tx, riskId);
      const rubric = await getCurrentRubric(tx);
      const controlOptions = await listMitigatingControlOptions(tx, system);
      // The Risk appetite and whether this Risk is in breach of it (#635): computed here, on the same snapshot, never stored.
      const risk = await tx.risk.findUnique({ where: { id: riskId }, select: { status: true } });
      const threshold = await readRiskAppetiteThreshold(tx);
      const breach = risk ? breachOf({ status: risk.status, ratings: ratings.filter(isCompleteRating).slice(0, 1) }, threshold) : null;
      return { ratings, rubric, controlOptions, appetite: { threshold, breach } };
    },
    { isolationLevel: "RepeatableRead", timeout: 30_000, maxWait: 30_000 },
  );
}
