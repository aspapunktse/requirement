-- CreateEnum
CREATE TYPE "AiRiskTier" AS ENUM ('MINIMAL', 'LIMITED', 'HIGH', 'PROHIBITED');

-- CreateEnum
CREATE TYPE "AiUseCaseReviewStatus" AS ENUM ('PENDING_REVIEW', 'APPROVED', 'REJECTED');

-- CreateEnum
CREATE TYPE "AiUseCaseHistoryKind" AS ENUM ('CREATED', 'EDITED');

-- CreateTable
CREATE TABLE "AiUseCase" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "systemId" TEXT NOT NULL,
    "ownerId" TEXT NOT NULL,
    "intendedUse" TEXT NOT NULL,
    "modelReference" TEXT NOT NULL,
    "dataCategories" TEXT[],
    "humanOversight" TEXT NOT NULL,
    "riskTier" "AiRiskTier" NOT NULL,
    "reviewStatus" "AiUseCaseReviewStatus" NOT NULL DEFAULT 'PENDING_REVIEW',
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AiUseCase_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AiUseCaseInformationType" (
    "useCaseId" TEXT NOT NULL,
    "informationTypeId" TEXT NOT NULL,

    CONSTRAINT "AiUseCaseInformationType_pkey" PRIMARY KEY ("useCaseId","informationTypeId")
);

-- CreateTable
CREATE TABLE "AiUseCaseHistory" (
    "id" TEXT NOT NULL,
    "useCaseId" TEXT NOT NULL,
    "kind" "AiUseCaseHistoryKind" NOT NULL,
    "detail" TEXT NOT NULL,
    "actorId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AiUseCaseHistory_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "AiUseCase_systemId_idx" ON "AiUseCase"("systemId");

-- CreateIndex
CREATE INDEX "AiUseCase_ownerId_idx" ON "AiUseCase"("ownerId");

-- CreateIndex
CREATE INDEX "AiUseCaseInformationType_informationTypeId_idx" ON "AiUseCaseInformationType"("informationTypeId");

-- CreateIndex
CREATE INDEX "AiUseCaseHistory_useCaseId_createdAt_idx" ON "AiUseCaseHistory"("useCaseId", "createdAt");

-- AddForeignKey
ALTER TABLE "AiUseCase" ADD CONSTRAINT "AiUseCase_systemId_fkey" FOREIGN KEY ("systemId") REFERENCES "System"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AiUseCase" ADD CONSTRAINT "AiUseCase_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AiUseCaseInformationType" ADD CONSTRAINT "AiUseCaseInformationType_useCaseId_fkey" FOREIGN KEY ("useCaseId") REFERENCES "AiUseCase"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AiUseCaseInformationType" ADD CONSTRAINT "AiUseCaseInformationType_informationTypeId_fkey" FOREIGN KEY ("informationTypeId") REFERENCES "InformationType"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AiUseCaseHistory" ADD CONSTRAINT "AiUseCaseHistory_useCaseId_fkey" FOREIGN KEY ("useCaseId") REFERENCES "AiUseCase"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Hand-written check the schema can't express: text is never blank.
ALTER TABLE "AiUseCase" ADD CONSTRAINT "AiUseCase_text_check" CHECK (btrim("name") <> '' AND btrim("intendedUse") <> '' AND btrim("modelReference") <> '' AND btrim("humanOversight") <> '');
