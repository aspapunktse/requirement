-- The Evidence renewal state and history kinds of pausing and resuming a request (#579). Added on their own: Postgres can't use an
-- enum value in the transaction that adds it, so the code and the next migration use them only after this one. Additive, no data
-- touched. The partial unique index "EvidenceRenewalRequest_one_open_per_setup" excludes only ACCEPTED and ENDED, so the new
-- PAUSED state is non-final and still counts as the setup's one open request, unchanged.
ALTER TYPE "EvidenceRenewalRequestState" ADD VALUE IF NOT EXISTS 'PAUSED';
ALTER TYPE "EvidenceRenewalHistoryKind" ADD VALUE IF NOT EXISTS 'REQUEST_PAUSED';
ALTER TYPE "EvidenceRenewalHistoryKind" ADD VALUE IF NOT EXISTS 'REQUEST_RESUMED';
