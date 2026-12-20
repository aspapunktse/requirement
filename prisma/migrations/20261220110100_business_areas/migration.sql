-- Business Areas (#665): an admin-curated grouping of Business Units. Adds a table, a nullable
-- column and a join table; no existing row is changed.

-- CreateTable
CREATE TABLE "BusinessArea" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "BusinessArea_pkey" PRIMARY KEY ("id")
);

-- CreateTable (implicit many-to-many: Business Risk Owners assigned a Business Area)
CREATE TABLE "_BusinessAreaToUser" (
    "A" TEXT NOT NULL,
    "B" TEXT NOT NULL,

    CONSTRAINT "_BusinessAreaToUser_AB_pkey" PRIMARY KEY ("A","B")
);

-- AlterTable
ALTER TABLE "BusinessUnit" ADD COLUMN "businessAreaId" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "BusinessArea_name_key" ON "BusinessArea"("name");

-- CreateIndex
CREATE INDEX "_BusinessAreaToUser_B_index" ON "_BusinessAreaToUser"("B");

-- CreateIndex
CREATE INDEX "BusinessUnit_businessAreaId_idx" ON "BusinessUnit"("businessAreaId");

-- AddForeignKey
ALTER TABLE "BusinessUnit" ADD CONSTRAINT "BusinessUnit_businessAreaId_fkey" FOREIGN KEY ("businessAreaId") REFERENCES "BusinessArea"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "_BusinessAreaToUser" ADD CONSTRAINT "_BusinessAreaToUser_A_fkey" FOREIGN KEY ("A") REFERENCES "BusinessArea"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "_BusinessAreaToUser" ADD CONSTRAINT "_BusinessAreaToUser_B_fkey" FOREIGN KEY ("B") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
