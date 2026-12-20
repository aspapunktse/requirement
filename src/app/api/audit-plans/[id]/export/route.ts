import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { authorize } from "@/lib/api-authz";
import { invalidBody, readJson, refusalResponse } from "@/lib/audit-plan-api";
import { buildAuditPack } from "@/lib/audit-pack";
import { ROLES_ALLOWED_TO_EXPORT_PACKS, exportPackSchema } from "@/lib/audit-pack-rules";

/**
 * Builds the export pack of the approved Audit Plan with the selected signed-off Workpapers (#640) and answers it as JSON, for the page to
 * print as a PDF. Internal Auditors only: every other role, Admin included, gets 403 and nothing is read. 409 when the plan isn't approved
 * or a selected Workpaper isn't signed off; 400 when a selected Workpaper isn't one of the plan's audits'. Records one Change Event.
 */
export async function POST(request: NextRequest, ctx: RouteContext<"/api/audit-plans/[id]/export">) {
  const auth = await authorize(request, [...ROLES_ALLOWED_TO_EXPORT_PACKS]);
  if ("response" in auth) return auth.response;
  const { id } = await ctx.params;
  const parsed = exportPackSchema.safeParse(await readJson(request));
  if (!parsed.success) return invalidBody(parsed.error.issues);

  const outcome = await buildAuditPack({ id: auth.user.id, name: (await prisma.user.findUniqueOrThrow({ where: { id: auth.user.id }, select: { name: true } })).name }, id, parsed.data);
  if (outcome.kind !== "ok") return refusalResponse(outcome);
  return NextResponse.json({ pack: outcome.value });
}
