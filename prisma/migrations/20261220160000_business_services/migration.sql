-- CreateEnum
CREATE TYPE "BusinessServiceTier" AS ENUM ('CRITICAL', 'IMPORTANT');

-- CreateEnum
CREATE TYPE "RecoveryRole" AS ENUM ('PRIMARY', 'STANDBY', 'DATA_SOURCE', 'UPSTREAM_FEED', 'SUPPORTING', 'EXTERNAL_PROVIDER');

-- CreateEnum
CREATE TYPE "BusinessServiceHistoryKind" AS ENUM ('CREATED', 'EDITED');

-- CreateTable
CREATE TABLE "BusinessService" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "summary" TEXT NOT NULL,
    "ownerId" TEXT NOT NULL,
    "recoveryTimeHours" INTEGER NOT NULL,
    "recoveryPointMinutes" INTEGER NOT NULL,
    "tier" "BusinessServiceTier" NOT NULL,
    "maxOutageHours" INTEGER NOT NULL,
    "financialImpact" "ImpactLevel" NOT NULL,
    "legalImpact" "ImpactLevel" NOT NULL,
    "safetyImpact" "ImpactLevel" NOT NULL,
    "reputationImpact" "ImpactLevel" NOT NULL,
    "impactNote" TEXT NOT NULL,
    "impactAssessedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "impactAssessedById" TEXT NOT NULL,
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "BusinessService_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BusinessServiceSystem" (
    "serviceId" TEXT NOT NULL,
    "systemId" TEXT NOT NULL,
    "role" "RecoveryRole" NOT NULL,
    "recoveryTimeHours" INTEGER NOT NULL,
    "recoveryPointMinutes" INTEGER NOT NULL,

    CONSTRAINT "BusinessServiceSystem_pkey" PRIMARY KEY ("serviceId","systemId")
);

-- CreateTable
CREATE TABLE "BusinessServiceVendor" (
    "serviceId" TEXT NOT NULL,
    "vendorId" TEXT NOT NULL,
    "role" "RecoveryRole" NOT NULL,
    "recoveryTimeHours" INTEGER NOT NULL,
    "recoveryPointMinutes" INTEGER NOT NULL,

    CONSTRAINT "BusinessServiceVendor_pkey" PRIMARY KEY ("serviceId","vendorId")
);

-- CreateTable
CREATE TABLE "BusinessServiceHistory" (
    "id" TEXT NOT NULL,
    "serviceId" TEXT NOT NULL,
    "kind" "BusinessServiceHistoryKind" NOT NULL,
    "detail" TEXT NOT NULL,
    "actorId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "BusinessServiceHistory_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "BusinessService_ownerId_idx" ON "BusinessService"("ownerId");

-- CreateIndex
CREATE INDEX "BusinessServiceSystem_systemId_idx" ON "BusinessServiceSystem"("systemId");

-- CreateIndex
CREATE INDEX "BusinessServiceVendor_vendorId_idx" ON "BusinessServiceVendor"("vendorId");

-- CreateIndex
CREATE INDEX "BusinessServiceHistory_serviceId_createdAt_idx" ON "BusinessServiceHistory"("serviceId", "createdAt");

-- AddForeignKey
ALTER TABLE "BusinessService" ADD CONSTRAINT "BusinessService_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BusinessServiceSystem" ADD CONSTRAINT "BusinessServiceSystem_serviceId_fkey" FOREIGN KEY ("serviceId") REFERENCES "BusinessService"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BusinessServiceSystem" ADD CONSTRAINT "BusinessServiceSystem_systemId_fkey" FOREIGN KEY ("systemId") REFERENCES "System"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BusinessServiceVendor" ADD CONSTRAINT "BusinessServiceVendor_serviceId_fkey" FOREIGN KEY ("serviceId") REFERENCES "BusinessService"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BusinessServiceVendor" ADD CONSTRAINT "BusinessServiceVendor_vendorId_fkey" FOREIGN KEY ("vendorId") REFERENCES "Vendor"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BusinessServiceHistory" ADD CONSTRAINT "BusinessServiceHistory_serviceId_fkey" FOREIGN KEY ("serviceId") REFERENCES "BusinessService"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- Hand-written checks the schema can't express.
-- Text is never blank; targets are whole numbers >= 0 (the columns are INTEGER already).
ALTER TABLE "BusinessService" ADD CONSTRAINT "BusinessService_text_check" CHECK (btrim("name") <> '' AND btrim("summary") <> '' AND btrim("impactNote") <> '');
ALTER TABLE "BusinessService" ADD CONSTRAINT "BusinessService_targets_check" CHECK ("recoveryTimeHours" >= 0 AND "recoveryPointMinutes" >= 0 AND "maxOutageHours" >= 0);
ALTER TABLE "BusinessServiceSystem" ADD CONSTRAINT "BusinessServiceSystem_targets_check" CHECK ("recoveryTimeHours" >= 0 AND "recoveryPointMinutes" >= 0);
ALTER TABLE "BusinessServiceVendor" ADD CONSTRAINT "BusinessServiceVendor_targets_check" CHECK ("recoveryTimeHours" >= 0 AND "recoveryPointMinutes" >= 0);
-- A Vendor is never the primary.
ALTER TABLE "BusinessServiceVendor" ADD CONSTRAINT "BusinessServiceVendor_role_check" CHECK ("role" <> 'PRIMARY');
-- At most one primary System per service. (Exactly one while the service has System dependencies is kept in code: deleting the primary
-- System removes its row, and the service then has none until an editor picks one.)
CREATE UNIQUE INDEX "BusinessServiceSystem_one_primary" ON "BusinessServiceSystem"("serviceId") WHERE "role" = 'PRIMARY';
