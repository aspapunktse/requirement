-- When and why an Evidence renewal request is paused (#579, slice 4 of #548). Additive only: two nullable columns on the request,
-- NULL on every existing row (none is paused). Nothing here can raise on existing data, and on an empty database it changes no row.
-- The full pause and resume record is in the setup's history; these two are what the card and the queue show while it lasts.

-- AlterTable
ALTER TABLE "EvidenceRenewalRequest" ADD COLUMN "pausedAt" TIMESTAMP(3),
ADD COLUMN "pauseReason" TEXT;
