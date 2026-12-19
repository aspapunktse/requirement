-- Organization Policies (#613, slice 4 of #552): the owner's completed reviews. Additive only: one new enum ("PolicyReviewOutcome"),
-- one new table ("OrganizationPolicyReview"), a lookup index and three foreign keys. It writes no row and rewrites none, so it can't
-- raise on existing data, and on an empty database it only creates the empty table. Nothing is backfilled: no review has been
-- recorded before this slice, and the next review date stays derived on read (the latest completed review or the current version's
-- publication day, plus the policy's cadence), so a cadence change needs no rewrite.

-- CreateEnum
CREATE TYPE "PolicyReviewOutcome" AS ENUM ('NO_CHANGE', 'REVISE');

-- CreateTable
CREATE TABLE "OrganizationPolicyReview" (
    "id" TEXT NOT NULL,
    "policyId" TEXT NOT NULL,
    "versionId" TEXT NOT NULL,
    "outcome" "PolicyReviewOutcome" NOT NULL,
    "completedById" TEXT NOT NULL,
    "completedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "note" TEXT,

    CONSTRAINT "OrganizationPolicyReview_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "OrganizationPolicyReview_policyId_completedAt_idx" ON "OrganizationPolicyReview"("policyId", "completedAt");

-- AddForeignKey
ALTER TABLE "OrganizationPolicyReview" ADD CONSTRAINT "OrganizationPolicyReview_policyId_fkey" FOREIGN KEY ("policyId") REFERENCES "OrganizationPolicy"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OrganizationPolicyReview" ADD CONSTRAINT "OrganizationPolicyReview_versionId_fkey" FOREIGN KEY ("versionId") REFERENCES "OrganizationPolicyVersion"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OrganizationPolicyReview" ADD CONSTRAINT "OrganizationPolicyReview_completedById_fkey" FOREIGN KEY ("completedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
