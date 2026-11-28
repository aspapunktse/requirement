/**
 * The data behind the posture brief of a System (#468, OSCAL roadmap #462): for a date range, whether each Control was Fulfilled
 * and verified across it. Always computed, never stored, and read in one RepeatableRead transaction from the status history
 * (ADR 0019), Evidence records (#455), Internal Audit evaluations, Risks and their history, compliance snapshots (#466) and
 * OSCAL Releases. Nothing here reads a stored brief, and the caller has already checked the acting user may see the System.
 *
 * Product-owner decisions (2026-11-28): one System in the first version; "verified" means an Internal Audit finding in the
 * period, and a System Owner's self-assessment is shown apart and never counts; everyone who can see the System can see it.
 */
import { prisma } from "@/lib/prisma";
import { READ_SNAPSHOT } from "@/lib/read-transaction";
import { effectiveExpiry } from "@/lib/evidence";
import { frameworkLabel } from "@/lib/framework-label";
import { controlTimeline, evidenceCoverage, type ControlTimeline, type EvidenceCoverage, type Period } from "@/lib/posture-brief-rules";

export type EvidenceLine = { id: string; title: string; collectedAt: Date; expiresAt: Date | null };
export type FindingLine = {
  outcome: "CONFORMING" | "OBSERVATION" | "NONCONFORMITY";
  comment: string;
  evaluatedAt: Date;
  evaluatedBy: string;
  auditId: string;
  auditTitle: string;
};

export type PostureControl = {
  controlId: string;
  code: string;
  title: string;
    /** The Assessment's stored status now; null when the Control no longer applies to the System (its Assessment was removed). */
  currentStatus: string | null;
  timeline: ControlTimeline;
  evidence: { coverage: EvidenceCoverage; items: EvidenceLine[]; validityMonths: number | null };
  /** Internal Audit findings on this Control in the period, oldest first. A finding of any outcome is a verification. */
  findings: FindingLine[];
  /** The System Owner's latest answer, shown apart from the findings and never counted as verified. */
  selfAssessment: { answer: string; assessedAt: Date | null } | null;
};

export type PostureRisk = {
  riskId: string;
  title: string;
  /** Opened in the period (the Risk's creation). */
  openedAt: Date | null;
  /** Status changes in the period, oldest first (a creation row is the opening, not a change). */
  changes: { at: Date; from: string | null; to: string; by: string | null }[];
};

export type PostureTrend = { frameworkId: string; label: string; points: { day: string; percentage: number | null }[] };
export type PostureRelease = { number: number; createdAt: Date; trigger: string; auditTitle: string | null };

export type PostureBrief = {
  system: { id: string; name: string };
  period: { from: string; to: string; days: number };
  controls: PostureControl[];
  risks: PostureRisk[];
  trends: PostureTrend[];
  releases: PostureRelease[];
  /** The earliest status-history row of the System, or null when it has none (every Control's past is then unknown). */
  historyBeganAt: Date | null;
};

export async function loadPostureBrief(system: { id: string; name: string }, period: Period): Promise<PostureBrief> {
  return prisma.$transaction(async (tx) => {
    const systemId = system.id;
    const { start, end } = period;
    const assessments = await tx.controlAssessment.findMany({
      where: { systemId },
      select: {
        id: true,
        controlId: true,
        status: true,
        selfAssessmentAnswer: true,
        assessedAt: true,
        control: { select: { code: true, title: true, evidenceValidityMonths: true } },
        evidenceItems: { select: { id: true, title: true, url: true, kind: true, collectedAt: true, expiresAt: true, systemDocument: { select: { documentRequirement: { select: { name: true } } } } } },
      },
    });
    const history = await tx.statusChange.findMany({
      where: { systemId, subjectType: "CONTROL_ASSESSMENT", changedAt: { lt: end } },
      select: { subjectId: true, controlId: true, fromStatus: true, toStatus: true, changedAt: true, actor: { select: { name: true } } },
      orderBy: [{ changedAt: "asc" }, { id: "asc" }],
    });
    const evaluations = await tx.checkUpEvaluation.findMany({
      where: { evaluatedAt: { gte: start, lt: end }, checkUp: { systemId, withdrawal: null } },
      select: {
        outcome: true,
        comment: true,
        evaluatedAt: true,
        evaluatedBy: { select: { name: true } },
        checkUp: { select: { controlId: true, internalAudit: { select: { id: true, title: true } } } },
      },
      orderBy: { evaluatedAt: "asc" },
    });
    const openedRisks = await tx.risk.findMany({ where: { systemId, createdAt: { gte: start, lt: end } }, select: { id: true, title: true, createdAt: true } });
    const riskHistory = await tx.statusChange.findMany({
      where: { systemId, subjectType: "RISK", fromStatus: { not: null }, changedAt: { gte: start, lt: end } },
      select: { subjectId: true, fromStatus: true, toStatus: true, changedAt: true, actor: { select: { name: true } } },
      orderBy: [{ changedAt: "asc" }, { id: "asc" }],
    });
    const changedRiskIds = [...new Set(riskHistory.map((h) => h.subjectId))].filter((id) => !openedRisks.some((r) => r.id === id));
    const changedRisks = changedRiskIds.length > 0 ? await tx.risk.findMany({ where: { id: { in: changedRiskIds } }, select: { id: true, title: true } }) : [];
    const snapshots = await tx.complianceSnapshot.findMany({
      where: { systemId, day: { gte: start, lt: end } },
      select: { frameworkId: true, day: true, percentage: true, framework: { select: { name: true, version: true } } },
      orderBy: { day: "asc" },
    });
    const releases = await tx.oscalRelease.findMany({
      where: { systemId, createdAt: { gte: start, lt: end } },
      select: { number: true, createdAt: true, trigger: true, internalAudit: { select: { title: true } } },
      orderBy: { number: "asc" },
    });
    const historyBegan = await tx.statusChange.findFirst({ where: { systemId, subjectType: "CONTROL_ASSESSMENT" }, select: { changedAt: true }, orderBy: { changedAt: "asc" } });

    const rowsByControl = new Map<string, typeof history>();
    for (const h of history) if (h.controlId) rowsByControl.set(h.controlId, [...(rowsByControl.get(h.controlId) ?? []), h]);

    const toLine = (a: (typeof assessments)[number]) => ({
      items: a.evidenceItems.map((e): EvidenceLine => ({
        id: e.id,
        title: e.title || e.systemDocument?.documentRequirement.name || e.url || (e.kind === "DOCUMENT" ? "Document" : "Link"),
        collectedAt: e.collectedAt,
        expiresAt: effectiveExpiry(e, a.control.evidenceValidityMonths),
      })),
    });
    const findingsOf = (controlId: string): FindingLine[] =>
      evaluations
        .filter((e) => e.checkUp.controlId === controlId)
        .map((e) => ({ outcome: e.outcome, comment: e.comment, evaluatedAt: e.evaluatedAt, evaluatedBy: e.evaluatedBy.name, auditId: e.checkUp.internalAudit.id, auditTitle: e.checkUp.internalAudit.title }));
    const timelineOf = (controlId: string, currentId: string | null) =>
      controlTimeline(
        (rowsByControl.get(controlId) ?? []).map((h) => ({ subjectId: h.subjectId, changedAt: h.changedAt, fromStatus: h.fromStatus, toStatus: h.toStatus, by: h.actor?.name ?? null })),
        period,
        currentId,
      );

    const current = assessments.map((a): PostureControl => {
      const { items } = toLine(a);
      return {
        controlId: a.controlId,
        code: a.control.code,
        title: a.control.title,
        currentStatus: a.status,
        timeline: timelineOf(a.controlId, a.id),
        evidence: { coverage: evidenceCoverage(items, period), items: items.sort((x, y) => x.collectedAt.getTime() - y.collectedAt.getTime()), validityMonths: a.control.evidenceValidityMonths },
        findings: findingsOf(a.controlId),
        selfAssessment: a.selfAssessmentAnswer ? { answer: a.selfAssessmentAnswer, assessedAt: a.assessedAt } : null,
      };
    });
    // A Control whose Assessment was removed (it stopped applying) keeps its history (ADR 0019) and its Check-up findings, so it
    // stays in the brief, with no current status and no Evidence (that went with the Assessment).
    const presentIds = new Set(assessments.map((a) => a.controlId));
    const removedIds = [...new Set([...rowsByControl.keys(), ...evaluations.map((e) => e.checkUp.controlId)])].filter((id) => !presentIds.has(id));
    const removedControls = removedIds.length > 0 ? await tx.control.findMany({ where: { id: { in: removedIds } }, select: { id: true, code: true, title: true } }) : [];
    const removed = removedControls.map(
      (c): PostureControl => ({
        controlId: c.id,
        code: c.code,
        title: c.title,
        currentStatus: null,
        timeline: timelineOf(c.id, null),
        evidence: { coverage: evidenceCoverage([], period), items: [], validityMonths: null },
        findings: findingsOf(c.id),
        selfAssessment: null,
      }),
    );
    const controls = [...current, ...removed].sort((x, y) => x.code.localeCompare(y.code, undefined, { numeric: true }));

    const riskLine = (riskId: string, title: string, openedAt: Date | null): PostureRisk => ({
      riskId,
      title,
      openedAt,
      changes: riskHistory.filter((h) => h.subjectId === riskId).map((h) => ({ at: h.changedAt, from: h.fromStatus, to: h.toStatus, by: h.actor?.name ?? null })),
    });
    const risks = [...openedRisks.map((r) => riskLine(r.id, r.title, r.createdAt)), ...changedRisks.map((r) => riskLine(r.id, r.title, null))].sort(
      (x, y) => (x.openedAt ?? x.changes[0].at).getTime() - (y.openedAt ?? y.changes[0].at).getTime(),
    );

    const trendByFramework = new Map<string, PostureTrend>();
    for (const s of snapshots) {
      const trend = trendByFramework.get(s.frameworkId) ?? { frameworkId: s.frameworkId, label: frameworkLabel(s.framework), points: [] };
      trend.points.push({ day: s.day.toISOString().slice(0, 10), percentage: s.percentage });
      trendByFramework.set(s.frameworkId, trend);
    }

    return {
      system,
      period: { from: period.from, to: period.to, days: period.days },
      controls,
      risks,
      trends: [...trendByFramework.values()].sort((a, b) => a.label.localeCompare(b.label)),
      releases: releases.map((r) => ({ number: r.number, createdAt: r.createdAt, trigger: r.trigger, auditTitle: r.internalAudit?.title ?? null })),
      historyBeganAt: historyBegan?.changedAt ?? null,
    };
  }, READ_SNAPSHOT);
}

/** The headline counts of a brief. A Control with an unknown past, or a gap in it, is counted apart, never as Fulfilled or not. */
export function summarizePosture(controls: PostureControl[]) {
  const known = controls.filter((c) => c.timeline.kind === "known");
  return {
    total: controls.length,
    continuous: known.filter((c) => c.timeline.kind === "known" && c.timeline.continuous).length,
    changedOrNot: known.filter((c) => c.timeline.kind === "known" && !c.timeline.continuous && c.timeline.gaps.length === 0).length,
    unknown: controls.length - known.length + known.filter((c) => c.timeline.kind === "known" && c.timeline.gaps.length > 0).length,
    verified: controls.filter((c) => c.findings.length > 0).length,
    staleEvidence: controls.filter((c) => c.evidence.coverage.state === "partial" || (c.evidence.coverage.state === "none" && c.evidence.items.length > 0)).length,
  };
}
