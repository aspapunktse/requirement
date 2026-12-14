-- Vendor review programmes and reviews (#568, slice 2 of #549). Additive only: a Critical flag on Vendor (every existing
-- Vendor starts false) and three new tables. It copies and links nothing, and on an empty database it creates empty tables.
-- The VendorChangeKind values the code uses with it were added in the previous migration.

-- CreateEnum
CREATE TYPE "VendorReviewState" AS ENUM ('OPEN', 'COMPLETED', 'ENDED');

-- CreateEnum
CREATE TYPE "VendorReviewHistoryKind" AS ENUM ('PROGRAMME_SET', 'REASSIGNED', 'SCHEDULE_STOPPED', 'REVIEW_OPENED', 'REVIEW_ENDED', 'REVIEW_COMPLETED');

-- AlterTable
ALTER TABLE "Vendor" ADD COLUMN     "critical" BOOLEAN NOT NULL DEFAULT false;

-- CreateTable
CREATE TABLE "VendorReviewProgramme" (
    "vendorId" TEXT NOT NULL,
    "ownerId" TEXT NOT NULL,
    "reviewerId" TEXT NOT NULL,
    "firstDueDate" DATE NOT NULL,
    "nextDueDate" DATE NOT NULL,
    "stoppedAt" TIMESTAMP(3),
    "stoppedById" TEXT,
    "stoppedReason" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "VendorReviewProgramme_pkey" PRIMARY KEY ("vendorId")
);

-- CreateTable
CREATE TABLE "VendorReview" (
    "id" TEXT NOT NULL,
    "vendorId" TEXT NOT NULL,
    "dueDate" DATE NOT NULL,
    "ownerId" TEXT NOT NULL,
    "reviewerId" TEXT NOT NULL,
    "state" "VendorReviewState" NOT NULL DEFAULT 'OPEN',
    "openedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "completedAt" TIMESTAMP(3),
    "endedAt" TIMESTAMP(3),
    "endedById" TEXT,
    "endedReason" TEXT,

    CONSTRAINT "VendorReview_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "VendorReviewHistory" (
    "id" TEXT NOT NULL,
    "vendorId" TEXT NOT NULL,
    "reviewId" TEXT,
    "kind" "VendorReviewHistoryKind" NOT NULL,
    "detail" TEXT NOT NULL,
    "reason" TEXT,
    "actorId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "VendorReviewHistory_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "VendorReviewProgramme_ownerId_idx" ON "VendorReviewProgramme"("ownerId");

-- CreateIndex
CREATE INDEX "VendorReviewProgramme_reviewerId_idx" ON "VendorReviewProgramme"("reviewerId");

-- CreateIndex
CREATE INDEX "VendorReviewProgramme_nextDueDate_idx" ON "VendorReviewProgramme"("nextDueDate");

-- CreateIndex
CREATE INDEX "VendorReview_ownerId_idx" ON "VendorReview"("ownerId");

-- CreateIndex
CREATE INDEX "VendorReview_reviewerId_idx" ON "VendorReview"("reviewerId");

-- CreateIndex
CREATE UNIQUE INDEX "VendorReview_vendorId_dueDate_key" ON "VendorReview"("vendorId", "dueDate");

-- CreateIndex
CREATE INDEX "VendorReviewHistory_vendorId_createdAt_idx" ON "VendorReviewHistory"("vendorId", "createdAt");

-- AddForeignKey
ALTER TABLE "VendorReviewProgramme" ADD CONSTRAINT "VendorReviewProgramme_vendorId_fkey" FOREIGN KEY ("vendorId") REFERENCES "Vendor"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "VendorReviewProgramme" ADD CONSTRAINT "VendorReviewProgramme_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "VendorReviewProgramme" ADD CONSTRAINT "VendorReviewProgramme_reviewerId_fkey" FOREIGN KEY ("reviewerId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "VendorReview" ADD CONSTRAINT "VendorReview_vendorId_fkey" FOREIGN KEY ("vendorId") REFERENCES "Vendor"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "VendorReview" ADD CONSTRAINT "VendorReview_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "VendorReview" ADD CONSTRAINT "VendorReview_reviewerId_fkey" FOREIGN KEY ("reviewerId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "VendorReviewHistory" ADD CONSTRAINT "VendorReviewHistory_vendorId_fkey" FOREIGN KEY ("vendorId") REFERENCES "Vendor"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "VendorReviewHistory" ADD CONSTRAINT "VendorReviewHistory_reviewId_fkey" FOREIGN KEY ("reviewId") REFERENCES "VendorReview"("id") ON DELETE SET NULL ON UPDATE CASCADE;


-- At most one open review per Vendor. Written by hand because Prisma's schema language can't express a partial index; it is
-- not declared in schema.prisma (which says so), and `prisma migrate diff` does not report it as drift. Together with the
-- unique key on ("vendorId", "dueDate") above, it is what makes a retried or concurrent nightly run unable to add a second review.
CREATE UNIQUE INDEX "VendorReview_one_open_per_vendor" ON "VendorReview"("vendorId") WHERE "state" = 'OPEN';
