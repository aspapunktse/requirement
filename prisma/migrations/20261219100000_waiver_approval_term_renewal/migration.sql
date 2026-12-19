-- Waiver Approvals (#604, slice 2 of #550): term and renewal. Additive only: two nullable columns on "WaiverApproval", an index and a
-- self-referencing key. It writes no row and rewrites none, so it can't raise on existing data, and on an empty database it changes
-- nothing. Existing APPROVED rows keep their expiry (the requested date); existing rows have no renewal link and no shortening reason.

-- AlterTable
ALTER TABLE "WaiverApproval" ADD COLUMN     "termReason" TEXT,
ADD COLUMN     "renewsId" TEXT;

-- CreateIndex
CREATE INDEX "WaiverApproval_renewsId_idx" ON "WaiverApproval"("renewsId");

-- AddForeignKey
ALTER TABLE "WaiverApproval" ADD CONSTRAINT "WaiverApproval_renewsId_fkey" FOREIGN KEY ("renewsId") REFERENCES "WaiverApproval"("id") ON DELETE SET NULL ON UPDATE CASCADE;
