-- Organization Policies (#613, slice 4 of #552): a new history kind for a completed owner review. It only adds an enum value, and it is
-- written in its own migration because a value added with ALTER TYPE ... ADD VALUE can't be used in the migration that adds it (the
-- next migration, 20261219140100_organization_policy_reviews, creates the review table; no row uses the value there). It touches no
-- row, so it can't raise on existing data and is a no-op on an empty database.

-- AlterEnum
ALTER TYPE "OrganizationPolicyHistoryKind" ADD VALUE 'REVIEW_COMPLETED';
