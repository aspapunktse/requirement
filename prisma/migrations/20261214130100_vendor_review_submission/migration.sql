-- Vendor review questionnaire, answers, evidence, scope and revisions (#569, slice 3 of #549). Additive only: one nullable
-- link and three nullable columns on VendorReview, a nullable column on VendorReviewHistory (every existing review keeps no template version and no submission), and new empty
-- tables. It copies nothing and on an empty database creates empty tables. The VendorReviewHistoryKind values the code uses with it
-- were added in the previous migration. No questionnaire version is seeded: a review opened with none has no questions.

-- CreateEnum
CREATE TYPE "VendorReviewAnswerType" AS ENUM ('FREE_TEXT', 'YES_NO_NA');

-- CreateEnum
CREATE TYPE "VendorReviewChoice" AS ENUM ('YES', 'NO', 'NOT_APPLICABLE');

-- AlterTable
ALTER TABLE "VendorReview" ADD COLUMN     "returnComment" TEXT,
ADD COLUMN     "returnedAt" TIMESTAMP(3),
ADD COLUMN     "submittedAt" TIMESTAMP(3),
ADD COLUMN     "templateVersionId" TEXT;

-- AlterTable
ALTER TABLE "VendorReviewHistory" ADD COLUMN     "systemId" TEXT;

-- CreateTable
CREATE TABLE "VendorReviewTemplateVersion" (
    "id" TEXT NOT NULL,
    "version" INTEGER NOT NULL,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "publishedAt" TIMESTAMP(3),
    "publishedById" TEXT,

    CONSTRAINT "VendorReviewTemplateVersion_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "VendorReviewQuestion" (
    "id" TEXT NOT NULL,
    "versionId" TEXT NOT NULL,
    "position" INTEGER NOT NULL,
    "text" TEXT NOT NULL,
    "helpText" TEXT,
    "answerType" "VendorReviewAnswerType" NOT NULL,

    CONSTRAINT "VendorReviewQuestion_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "VendorReviewAnswer" (
    "reviewId" TEXT NOT NULL,
    "questionId" TEXT NOT NULL,
    "text" TEXT,
    "choice" "VendorReviewChoice",
    "comment" TEXT,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "VendorReviewAnswer_pkey" PRIMARY KEY ("reviewId","questionId")
);

-- CreateTable
CREATE TABLE "VendorReviewScope" (
    "reviewId" TEXT NOT NULL,
    "systemId" TEXT NOT NULL,
    "addedById" TEXT NOT NULL,
    "addedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "VendorReviewScope_pkey" PRIMARY KEY ("reviewId","systemId")
);

-- CreateTable
CREATE TABLE "VendorReviewEvidence" (
    "id" TEXT NOT NULL,
    "reviewId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "url" TEXT,
    "reference" TEXT,
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "VendorReviewEvidence_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "VendorReviewEvidenceSystem" (
    "evidenceId" TEXT NOT NULL,
    "systemId" TEXT NOT NULL,

    CONSTRAINT "VendorReviewEvidenceSystem_pkey" PRIMARY KEY ("evidenceId","systemId")
);

-- CreateTable
CREATE TABLE "VendorReviewRevision" (
    "id" TEXT NOT NULL,
    "reviewId" TEXT NOT NULL,
    "number" INTEGER NOT NULL,
    "submittedById" TEXT NOT NULL,
    "submittedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "snapshot" JSONB NOT NULL,

    CONSTRAINT "VendorReviewRevision_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "VendorReviewTemplateVersion_version_key" ON "VendorReviewTemplateVersion"("version");

-- CreateIndex
CREATE UNIQUE INDEX "VendorReviewQuestion_versionId_position_key" ON "VendorReviewQuestion"("versionId", "position");

-- CreateIndex
CREATE INDEX "VendorReviewScope_systemId_idx" ON "VendorReviewScope"("systemId");

-- CreateIndex
CREATE INDEX "VendorReviewEvidence_reviewId_idx" ON "VendorReviewEvidence"("reviewId");

-- CreateIndex
CREATE INDEX "VendorReviewEvidenceSystem_systemId_idx" ON "VendorReviewEvidenceSystem"("systemId");

-- CreateIndex
CREATE UNIQUE INDEX "VendorReviewRevision_reviewId_number_key" ON "VendorReviewRevision"("reviewId", "number");

-- CreateIndex
CREATE INDEX "VendorReview_templateVersionId_idx" ON "VendorReview"("templateVersionId");

-- AddForeignKey
ALTER TABLE "VendorReview" ADD CONSTRAINT "VendorReview_templateVersionId_fkey" FOREIGN KEY ("templateVersionId") REFERENCES "VendorReviewTemplateVersion"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "VendorReviewQuestion" ADD CONSTRAINT "VendorReviewQuestion_versionId_fkey" FOREIGN KEY ("versionId") REFERENCES "VendorReviewTemplateVersion"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "VendorReviewAnswer" ADD CONSTRAINT "VendorReviewAnswer_reviewId_fkey" FOREIGN KEY ("reviewId") REFERENCES "VendorReview"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "VendorReviewAnswer" ADD CONSTRAINT "VendorReviewAnswer_questionId_fkey" FOREIGN KEY ("questionId") REFERENCES "VendorReviewQuestion"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "VendorReviewScope" ADD CONSTRAINT "VendorReviewScope_reviewId_fkey" FOREIGN KEY ("reviewId") REFERENCES "VendorReview"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "VendorReviewScope" ADD CONSTRAINT "VendorReviewScope_systemId_fkey" FOREIGN KEY ("systemId") REFERENCES "System"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "VendorReviewEvidence" ADD CONSTRAINT "VendorReviewEvidence_reviewId_fkey" FOREIGN KEY ("reviewId") REFERENCES "VendorReview"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "VendorReviewEvidenceSystem" ADD CONSTRAINT "VendorReviewEvidenceSystem_evidenceId_fkey" FOREIGN KEY ("evidenceId") REFERENCES "VendorReviewEvidence"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "VendorReviewEvidenceSystem" ADD CONSTRAINT "VendorReviewEvidenceSystem_systemId_fkey" FOREIGN KEY ("systemId") REFERENCES "System"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "VendorReviewRevision" ADD CONSTRAINT "VendorReviewRevision_reviewId_fkey" FOREIGN KEY ("reviewId") REFERENCES "VendorReview"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- At most one draft of the questionnaire. Written by hand because Prisma's schema language can't express a partial unique index; it is
-- not declared in schema.prisma, and `prisma migrate diff` does not report it as drift.
CREATE UNIQUE INDEX "VendorReviewTemplateVersion_one_draft" ON "VendorReviewTemplateVersion"((true)) WHERE "publishedAt" IS NULL;
