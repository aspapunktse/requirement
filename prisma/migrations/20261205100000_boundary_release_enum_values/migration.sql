-- #470: a Boundary release writes a Change Event of its own, and the System releases it cuts have their own trigger. Purely
-- additive: two enum values, no change to any row or column. The values are only used by application code, never in this file
-- (nor in the next migration), because Postgres can't use an enum value in the migration that adds it.
ALTER TYPE "ChangeEventAction" ADD VALUE IF NOT EXISTS 'BOUNDARY_RELEASE_MADE';
ALTER TYPE "OscalReleaseTrigger" ADD VALUE IF NOT EXISTS 'BOUNDARY_RELEASE';
