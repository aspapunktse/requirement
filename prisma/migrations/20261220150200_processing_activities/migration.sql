-- CreateEnum
CREATE TYPE "TransferSafeguard" AS ENUM ('ADEQUACY_DECISION', 'STANDARD_CONTRACTUAL_CLAUSES', 'BINDING_CORPORATE_RULES', 'DEROGATION', 'NONE_IN_PLACE');

-- CreateEnum
CREATE TYPE "ProcessingActivityHistoryKind" AS ENUM ('CREATED', 'EDITED');

-- CreateTable
CREATE TABLE "ProcessingActivity" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "purpose" TEXT NOT NULL,
    "ownerId" TEXT NOT NULL,
    "categoriesOfPeople" TEXT NOT NULL,
    "retention" TEXT NOT NULL,
    "recipients" TEXT NOT NULL,
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ProcessingActivity_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ProcessingActivitySystem" (
    "activityId" TEXT NOT NULL,
    "systemId" TEXT NOT NULL,

    CONSTRAINT "ProcessingActivitySystem_pkey" PRIMARY KEY ("activityId","systemId")
);

-- CreateTable
CREATE TABLE "ProcessingActivityInformationType" (
    "activityId" TEXT NOT NULL,
    "informationTypeId" TEXT NOT NULL,

    CONSTRAINT "ProcessingActivityInformationType_pkey" PRIMARY KEY ("activityId","informationTypeId")
);

-- CreateTable
CREATE TABLE "ProcessingActivityVendor" (
    "activityId" TEXT NOT NULL,
    "vendorId" TEXT NOT NULL,

    CONSTRAINT "ProcessingActivityVendor_pkey" PRIMARY KEY ("activityId","vendorId")
);

-- CreateTable
CREATE TABLE "ProcessingActivityTransfer" (
    "id" TEXT NOT NULL,
    "activityId" TEXT NOT NULL,
    "position" INTEGER NOT NULL,
    "country" TEXT NOT NULL,
    "safeguard" "TransferSafeguard" NOT NULL,
    "vendorId" TEXT,
    "note" TEXT,

    CONSTRAINT "ProcessingActivityTransfer_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ProcessingActivityHistory" (
    "id" TEXT NOT NULL,
    "activityId" TEXT NOT NULL,
    "kind" "ProcessingActivityHistoryKind" NOT NULL,
    "detail" TEXT NOT NULL,
    "actorId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ProcessingActivityHistory_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ProcessingActivity_ownerId_idx" ON "ProcessingActivity"("ownerId");

-- CreateIndex
CREATE INDEX "ProcessingActivitySystem_systemId_idx" ON "ProcessingActivitySystem"("systemId");

-- CreateIndex
CREATE INDEX "ProcessingActivityInformationType_informationTypeId_idx" ON "ProcessingActivityInformationType"("informationTypeId");

-- CreateIndex
CREATE INDEX "ProcessingActivityVendor_vendorId_idx" ON "ProcessingActivityVendor"("vendorId");

-- CreateIndex
CREATE INDEX "ProcessingActivityTransfer_activityId_position_idx" ON "ProcessingActivityTransfer"("activityId", "position");

-- CreateIndex
CREATE INDEX "ProcessingActivityTransfer_vendorId_idx" ON "ProcessingActivityTransfer"("vendorId");

-- CreateIndex
CREATE INDEX "ProcessingActivityHistory_activityId_createdAt_idx" ON "ProcessingActivityHistory"("activityId", "createdAt");

-- AddForeignKey
ALTER TABLE "ProcessingActivity" ADD CONSTRAINT "ProcessingActivity_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProcessingActivitySystem" ADD CONSTRAINT "ProcessingActivitySystem_activityId_fkey" FOREIGN KEY ("activityId") REFERENCES "ProcessingActivity"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProcessingActivitySystem" ADD CONSTRAINT "ProcessingActivitySystem_systemId_fkey" FOREIGN KEY ("systemId") REFERENCES "System"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProcessingActivityInformationType" ADD CONSTRAINT "ProcessingActivityInformationType_activityId_fkey" FOREIGN KEY ("activityId") REFERENCES "ProcessingActivity"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProcessingActivityInformationType" ADD CONSTRAINT "ProcessingActivityInformationType_informationTypeId_fkey" FOREIGN KEY ("informationTypeId") REFERENCES "InformationType"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProcessingActivityVendor" ADD CONSTRAINT "ProcessingActivityVendor_activityId_fkey" FOREIGN KEY ("activityId") REFERENCES "ProcessingActivity"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProcessingActivityVendor" ADD CONSTRAINT "ProcessingActivityVendor_vendorId_fkey" FOREIGN KEY ("vendorId") REFERENCES "Vendor"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProcessingActivityTransfer" ADD CONSTRAINT "ProcessingActivityTransfer_activityId_fkey" FOREIGN KEY ("activityId") REFERENCES "ProcessingActivity"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProcessingActivityTransfer" ADD CONSTRAINT "ProcessingActivityTransfer_vendorId_fkey" FOREIGN KEY ("vendorId") REFERENCES "Vendor"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProcessingActivityHistory" ADD CONSTRAINT "ProcessingActivityHistory_activityId_fkey" FOREIGN KEY ("activityId") REFERENCES "ProcessingActivity"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Hand-written checks the schema can't express: the structured text is never blank, and a transfer names a country.
ALTER TABLE "ProcessingActivity" ADD CONSTRAINT "ProcessingActivity_text_check" CHECK (btrim("name") <> '' AND btrim("purpose") <> '');
ALTER TABLE "ProcessingActivityTransfer" ADD CONSTRAINT "ProcessingActivityTransfer_country_check" CHECK (btrim("country") <> '' AND "position" >= 0);
