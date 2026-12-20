import { NextRequest, NextResponse } from "next/server";
import { authorize } from "@/lib/api-authz";
import { ROLES_ALLOWED_TO_READ_AUDIT_PLANS, ROLES_ALLOWED_TO_WRITE_AUDIT_PLANS, createAuditPlanSchema } from "@/lib/audit-plan-rules";
import { createAuditPlan, listAuditPlans, loadAuditPlan } from "@/lib/audit-plans";
import { invalidBody, readJson, refusalResponse } from "@/lib/audit-plan-api";

/** Every Audit Plan revision (year, revision, status, capacity, entry count). Internal Auditors and Admins only (#638). */
export async function GET(request: NextRequest) {
  const auth = await authorize(request, ROLES_ALLOWED_TO_READ_AUDIT_PLANS);
  if ("response" in auth) return auth.response;
  return NextResponse.json({ plans: await listAuditPlans() });
}

/** Creates the draft plan of a year. Internal Auditors only (an Admin gets 403); one plan per year, a second answers 409. */
export async function POST(request: NextRequest) {
  const auth = await authorize(request, ROLES_ALLOWED_TO_WRITE_AUDIT_PLANS);
  if ("response" in auth) return auth.response;
  const parsed = createAuditPlanSchema.safeParse(await readJson(request));
  if (!parsed.success) return invalidBody(parsed.error.issues);

  const outcome = await createAuditPlan(auth.user, parsed.data);
  if (outcome.kind !== "ok") return refusalResponse(outcome);
  return NextResponse.json({ plan: await loadAuditPlan(outcome.value) }, { status: 201 });
}
