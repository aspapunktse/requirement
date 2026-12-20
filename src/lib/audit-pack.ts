import { prisma } from "@/lib/prisma";
import { READ_SNAPSHOT } from "@/lib/read-transaction";
import { logChangeEvent } from "@/lib/change-events";
import { loadAuditPlanIn, type Outcome } from "@/lib/audit-plans";
import { loadWorkpapersIn } from "@/lib/workpapers";
import {
  PACK_EVENT_MARKER,
  PACK_FOREIGN_WORKPAPER_REFUSAL,
  PACK_NOT_APPROVED_REFUSAL,
  PACK_NOT_SIGNED_OFF_REFUSAL,
  type AuditPack,
  type ExportPackInput,
  type PackLogRow,
} from "@/lib/audit-pack-rules";

/**
 * The export pack service (#640). The route calls it after `authorize` (Internal Auditors only). The plan and the selected Workpapers are
 * read in one RepeatableRead snapshot, and the pack's Change Event is written in the same transaction, so a pack that was handed out always
 * has its line in the trail. Nothing is included silently: a plan that isn't the approved one, a Workpaper that isn't signed off and a
 * Workpaper that isn't one of the plan's audits' each refuse the whole pack. The pack holds the frozen plan and the signed revision of each
 * Workpaper (scope, population, sample, rationale, conclusion, evidence references); the preparer's private notes and the history of returns stay out.
 */

const planLabel = (plan: { year: number; revision: number }) => `Audit Plan ${plan.year}, revision ${plan.revision}`;

export async function buildAuditPack(actor: { id: string; name: string }, planId: string, input: ExportPackInput, now = new Date()): Promise<Outcome<AuditPack>> {
  return prisma.$transaction(async (tx) => {
    const plan = await loadAuditPlanIn(tx, planId, now);
    if (!plan) return { kind: "not-found" } as const;
    if (plan.status !== "APPROVED") return { kind: "conflict", message: PACK_NOT_APPROVED_REFUSAL } as const;

    const ids = [...new Set(input.workpaperIds)];
    const found = await loadWorkpapersIn(tx, ids);
    const planAudits = new Map(plan.entries.filter((entry) => entry.internalAudit).map((entry) => [entry.internalAudit!.id, entry]));
    if (found.length !== ids.length || found.some((workpaper) => !planAudits.has(workpaper.internalAuditId))) return { kind: "invalid", message: PACK_FOREIGN_WORKPAPER_REFUSAL } as const;
    const signed = found.map((workpaper) => ({ workpaper, revision: [...workpaper.revisions].reverse().find((revision) => revision.decision === "SIGNED_OFF") }));
    if (signed.some(({ workpaper, revision }) => workpaper.status !== "SIGNED_OFF" || !revision)) return { kind: "conflict", message: PACK_NOT_SIGNED_OFF_REFUSAL } as const;

    const pack: AuditPack = {
      builtAt: now.toISOString(),
      builtByName: actor.name,
      recipient: input.recipient || null,
      purpose: input.purpose ?? null,
      plan: {
        year: plan.year,
        revision: plan.revision,
        capacity: plan.capacity,
        approvedAt: plan.approvedAt,
        approvedByName: plan.approvedByName,
        entries: plan.entries.map((entry) => ({
          rank: entry.rank,
          name: entry.name,
          kind: entry.kind,
          inPlan: entry.inPlan,
          scoreRank: entry.scoreRank,
          parts: entry.parts,
          override: entry.override && { rank: entry.override.rank, reason: entry.override.reason },
          audit: entry.internalAudit && { title: entry.internalAudit.title, status: entry.internalAudit.status },
        })),
      },
      workpapers: signed
        .map(({ workpaper, revision }) => ({
          id: workpaper.id,
          auditTitle: workpaper.auditTitle,
          entryName: planAudits.get(workpaper.internalAuditId)?.name ?? null,
          preparedByName: workpaper.preparedByName,
          signedOffByName: revision!.decidedByName,
          signedOffAt: revision!.decidedAt,
          scope: revision!.scope,
          population: revision!.population,
          sampleSize: revision!.sampleSize,
          sampleRationale: revision!.sampleRationale,
          conclusion: revision!.conclusion,
          evidenceReferences: revision!.evidenceReferences,
        }))
        .sort((a, b) => (a.entryName ?? a.auditTitle).localeCompare(b.entryName ?? b.auditTitle)),
    };
    // The trail names the pack's size and who it was for, never what the Workpapers say.
    const count = pack.workpapers.length;
    await logChangeEvent(
      null,
      "AUDIT_PLAN_CHANGED",
      `${planLabel(plan)}: ${PACK_EVENT_MARKER} with ${count} signed-off ${count === 1 ? "Workpaper" : "Workpapers"}${pack.recipient ? ` for ${pack.recipient}` : ""}${pack.purpose ? ` (${pack.purpose})` : ""}`,
      actor.id,
      tx,
    );
    return { kind: "ok", value: pack } as const;
  }, READ_SNAPSHOT);
}

/** The packs built from a plan's year (every revision), newest first, read back from the audit trail. */
export async function listPackLog(year: number): Promise<PackLogRow[]> {
  const rows = await prisma.changeEvent.findMany({
    where: { action: "AUDIT_PLAN_CHANGED", detail: { startsWith: `Audit Plan ${year}, revision ` }, AND: { detail: { contains: `: ${PACK_EVENT_MARKER}` } } },
    orderBy: { createdAt: "desc" },
    take: 50,
    select: { id: true, createdAt: true, detail: true },
  });
  return rows.map((row) => ({ id: row.id, at: row.createdAt.toISOString(), detail: row.detail }));
}
