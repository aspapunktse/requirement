-- Boundary releases (#470, ADR 0018): stored, immutable OSCAL packages of a Compliance Boundary. A new table; no existing row or
-- column changes.

-- CreateTable
CREATE TABLE "BoundaryRelease" (
    "id" TEXT NOT NULL,
    "boundaryId" TEXT NOT NULL,
    "number" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdById" TEXT,
    "data" BYTEA NOT NULL,
    "sha256" TEXT NOT NULL,
    "manifest" JSONB NOT NULL,

    CONSTRAINT "BoundaryRelease_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "BoundaryRelease_createdById_idx" ON "BoundaryRelease"("createdById");

-- CreateIndex
CREATE UNIQUE INDEX "BoundaryRelease_boundaryId_number_key" ON "BoundaryRelease"("boundaryId", "number");

-- AddForeignKey
ALTER TABLE "BoundaryRelease" ADD CONSTRAINT "BoundaryRelease_boundaryId_fkey" FOREIGN KEY ("boundaryId") REFERENCES "ComplianceBoundary"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BoundaryRelease" ADD CONSTRAINT "BoundaryRelease_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
