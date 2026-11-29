-- Entra ID sign-in (#494): the Entra identity (tenant id + object id) a User signs in with. Add-only; both columns are NULL until
-- the User's first Entra sign-in. Postgres treats NULLs as distinct, so any number of unlinked Users can coexist.
ALTER TABLE "User" ADD COLUMN "entraTenantId" TEXT,
ADD COLUMN "entraObjectId" TEXT;

CREATE UNIQUE INDEX "User_entraTenantId_entraObjectId_key" ON "User"("entraTenantId", "entraObjectId");
