import { AuditPlanPageBody } from "../AuditPlanPageBody";

/** One Audit Plan revision (#640): the same register, opened on that plan. Internal Auditors and Admins only. */
export default async function AuditPlanPage({ params }: PageProps<"/audit-plans/[id]">) {
  const { id } = await params;
  return <AuditPlanPageBody planId={id} />;
}
