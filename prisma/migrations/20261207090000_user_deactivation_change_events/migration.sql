-- AlterEnum
-- The Change Events of deactivating Users (#365): a User deactivated, reactivated, and a Review Group seat removed by a
-- deactivation. No data change, and the values are not used in this migration (a new enum value can't be).
ALTER TYPE "ChangeEventAction" ADD VALUE 'USER_DEACTIVATED';
ALTER TYPE "ChangeEventAction" ADD VALUE 'USER_REACTIVATED';
ALTER TYPE "ChangeEventAction" ADD VALUE 'REVIEW_GROUP_MEMBER_REMOVED';
