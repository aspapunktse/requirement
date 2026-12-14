-- The shared Vendor record (#561, #358). Additive only: the Vendor and VendorChange tables and the System's nullable link.
-- It links nothing and copies nothing: System.vendor, vendorWebsiteUrl and vendorTrustUrl keep their values (linking existing
-- Systems is #562), and on an empty database it creates empty tables.

-- CreateEnum
CREATE TYPE "VendorChangeKind" AS ENUM ('CREATED', 'EDITED', 'RETIRED', 'REACTIVATED');

-- CreateTable
CREATE TABLE "Vendor" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "websiteUrl" TEXT,
    "trustUrl" TEXT,
    "retiredAt" TIMESTAMP(3),
    "retiredById" TEXT,
    "retiredReason" TEXT,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Vendor_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "VendorChange" (
    "id" TEXT NOT NULL,
    "vendorId" TEXT NOT NULL,
    "kind" "VendorChangeKind" NOT NULL,
    "detail" TEXT NOT NULL,
    "actorId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "VendorChange_pkey" PRIMARY KEY ("id")
);

-- AlterTable
ALTER TABLE "System" ADD COLUMN "vendorId" TEXT;

-- CreateIndex
CREATE INDEX "Vendor_name_idx" ON "Vendor"("name");

-- CreateIndex
CREATE INDEX "Vendor_retiredAt_idx" ON "Vendor"("retiredAt");

-- CreateIndex
CREATE INDEX "VendorChange_vendorId_createdAt_idx" ON "VendorChange"("vendorId", "createdAt");

-- CreateIndex
CREATE INDEX "System_vendorId_idx" ON "System"("vendorId");

-- AddForeignKey
ALTER TABLE "System" ADD CONSTRAINT "System_vendorId_fkey" FOREIGN KEY ("vendorId") REFERENCES "Vendor"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Vendor" ADD CONSTRAINT "Vendor_retiredById_fkey" FOREIGN KEY ("retiredById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Vendor" ADD CONSTRAINT "Vendor_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "VendorChange" ADD CONSTRAINT "VendorChange_vendorId_fkey" FOREIGN KEY ("vendorId") REFERENCES "Vendor"("id") ON DELETE CASCADE ON UPDATE CASCADE;
