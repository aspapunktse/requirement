-- CreateEnum
CREATE TYPE "AiDecisionOutcome" AS ENUM ('APPROVED', 'REJECTED');

-- AlterTable
ALTER TABLE "AiUseCase" ADD COLUMN "reviewCycle" INTEGER NOT NULL DEFAULT 1;

-- CreateTable
CREATE TABLE "AiUseCaseDecision" (
    "id" TEXT NOT NULL,
    "useCaseId" TEXT NOT NULL,
    "cycle" INTEGER NOT NULL,
    "outcome" "AiDecisionOutcome" NOT NULL,
    "reason" TEXT NOT NULL,
    "deciderId" TEXT NOT NULL,
    "reviewGroupId" TEXT NOT NULL,
    "reviewGroupName" TEXT NOT NULL,
    "decidedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AiUseCaseDecision_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "AiUseCaseDecision_useCaseId_cycle_key" ON "AiUseCaseDecision"("useCaseId", "cycle");

-- AddForeignKey
ALTER TABLE "AiUseCaseDecision" ADD CONSTRAINT "AiUseCaseDecision_useCaseId_fkey" FOREIGN KEY ("useCaseId") REFERENCES "AiUseCase"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Hand-written check the schema can't express: a decision always has a reason.
ALTER TABLE "AiUseCaseDecision" ADD CONSTRAINT "AiUseCaseDecision_reason_check" CHECK (btrim("reason") <> '');
