import type { Prisma } from "@prisma/client";

/** Locks the target row of a renewal setup (its Assessment or its implementation) `FOR UPDATE`: the lock every renewal write takes first. */
export async function lockTargetOf(db: Prisma.TransactionClient, setup: { controlAssessmentId: string | null; organizationControlImplementationId: string | null }) {
  if (setup.controlAssessmentId) await db.$queryRaw`SELECT "id" FROM "ControlAssessment" WHERE "id" = ${setup.controlAssessmentId} FOR UPDATE`;
  else if (setup.organizationControlImplementationId) {
    await db.$queryRaw`SELECT "id" FROM "OrganizationControlImplementation" WHERE "id" = ${setup.organizationControlImplementationId} FOR UPDATE`;
  }
}
