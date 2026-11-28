-- OSCAL Mapping Collection (#472): a person's override of a Control Mapping's OSCAL relationship, and the Framework Owner's
-- sign-off. Add-only: a new enum and nullable columns, so every existing row keeps working (no override means the default
-- of its Coverage; no digest means not reviewed). No data is read, changed or deleted, so nothing here can raise.

-- CreateEnum
CREATE TYPE "MappingRelationship" AS ENUM ('EQUIVALENT_TO', 'EQUAL_TO', 'SUBSET_OF', 'SUPERSET_OF', 'INTERSECTS_WITH');

-- AlterTable
ALTER TABLE "ControlMapping" ADD COLUMN     "relationshipOverride" "MappingRelationship",
ADD COLUMN     "reviewedDigest" TEXT;

-- AlterTable
ALTER TABLE "Framework" ADD COLUMN     "mappingsSignedOffAt" TIMESTAMP(3),
ADD COLUMN     "mappingsSignedOffById" TEXT,
ADD COLUMN     "mappingsSignedOffDigest" TEXT;

-- AddForeignKey
ALTER TABLE "Framework" ADD CONSTRAINT "Framework_mappingsSignedOffById_fkey" FOREIGN KEY ("mappingsSignedOffById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
