-- The decision of a Vendor review and its follow-up actions (#570, slice 4 of #549). Additive only: a new enum, nullable columns on
-- VendorReview (every existing review keeps no decision) and a new empty table. It copies nothing and on an empty database creates
-- an empty table. The VendorReviewHistoryKind values it uses were added in the previous migration.

-- CreateEnum
CREATE TYPE "VendorReviewDecision" AS ENUM ('APPROVED', 'APPROVED_WITH_FOLLOW_UP', 'ESCALATED');

-- AlterTable
ALTER TABLE "VendorReview" ADD COLUMN     "decision" "VendorReviewDecision",
ADD COLUMN     "decisionRationale" TEXT,
ADD COLUMN     "decidedById" TEXT,
ADD COLUMN     "decidedAt" TIMESTAMP(3),
ADD COLUMN     "escalatedToId" TEXT,
ADD COLUMN     "escalationAcknowledgedAt" TIMESTAMP(3),
ADD COLUMN     "escalationAcknowledgedById" TEXT;

-- CreateTable
CREATE TABLE "VendorReviewFollowUp" (
    "id" TEXT NOT NULL,
    "vendorId" TEXT NOT NULL,
    "reviewId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "ownerId" TEXT NOT NULL,
    "dueDate" DATE NOT NULL,
    "riskId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "doneAt" TIMESTAMP(3),
    "doneById" TEXT,

    CONSTRAINT "VendorReviewFollowUp_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "VendorReview_escalatedToId_idx" ON "VendorReview"("escalatedToId");

-- CreateIndex
CREATE INDEX "VendorReviewFollowUp_vendorId_doneAt_idx" ON "VendorReviewFollowUp"("vendorId", "doneAt");

-- CreateIndex
CREATE INDEX "VendorReviewFollowUp_reviewId_idx" ON "VendorReviewFollowUp"("reviewId");

-- CreateIndex
CREATE INDEX "VendorReviewFollowUp_ownerId_doneAt_idx" ON "VendorReviewFollowUp"("ownerId", "doneAt");

-- CreateIndex
CREATE INDEX "VendorReviewFollowUp_riskId_idx" ON "VendorReviewFollowUp"("riskId");

-- AddForeignKey
ALTER TABLE "VendorReview" ADD CONSTRAINT "VendorReview_escalatedToId_fkey" FOREIGN KEY ("escalatedToId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "VendorReviewFollowUp" ADD CONSTRAINT "VendorReviewFollowUp_vendorId_fkey" FOREIGN KEY ("vendorId") REFERENCES "Vendor"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "VendorReviewFollowUp" ADD CONSTRAINT "VendorReviewFollowUp_reviewId_fkey" FOREIGN KEY ("reviewId") REFERENCES "VendorReview"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "VendorReviewFollowUp" ADD CONSTRAINT "VendorReviewFollowUp_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "VendorReviewFollowUp" ADD CONSTRAINT "VendorReviewFollowUp_riskId_fkey" FOREIGN KEY ("riskId") REFERENCES "Risk"("id") ON DELETE SET NULL ON UPDATE CASCADE;
