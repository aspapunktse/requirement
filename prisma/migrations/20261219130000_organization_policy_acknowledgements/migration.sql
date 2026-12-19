-- Organization Policies (#612, slice 3 of #552): a User's acknowledgement of the exact version of a policy. Additive only: one new
-- table ("OrganizationPolicyAcknowledgement"), its unique index (one acknowledgement per User per version), a lookup index and two
-- foreign keys. It writes no row and rewrites none, so it can't raise on existing data, and on an empty database it only creates the
-- empty table. Nothing is backfilled: no version has been acknowledged before this slice, and who still has something to acknowledge is
-- derived on read, never stored.

-- CreateTable
CREATE TABLE "OrganizationPolicyAcknowledgement" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "versionId" TEXT NOT NULL,
    "acknowledgedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "OrganizationPolicyAcknowledgement_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "OrganizationPolicyAcknowledgement_versionId_idx" ON "OrganizationPolicyAcknowledgement"("versionId");

-- CreateIndex
CREATE UNIQUE INDEX "OrganizationPolicyAcknowledgement_userId_versionId_key" ON "OrganizationPolicyAcknowledgement"("userId", "versionId");

-- AddForeignKey
ALTER TABLE "OrganizationPolicyAcknowledgement" ADD CONSTRAINT "OrganizationPolicyAcknowledgement_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OrganizationPolicyAcknowledgement" ADD CONSTRAINT "OrganizationPolicyAcknowledgement_versionId_fkey" FOREIGN KEY ("versionId") REFERENCES "OrganizationPolicyVersion"("id") ON DELETE CASCADE ON UPDATE CASCADE;
