-- #46: a substantive change to a Control or Requirement definition writes a Change Event on each affected System. Purely additive:
-- two enum values, no change to any row or column. The values are only used by application code, never in this file (nor in the
-- next migration), because Postgres can't use an enum value in the migration that adds it.
ALTER TYPE "ChangeEventAction" ADD VALUE IF NOT EXISTS 'CONTROL_DEFINITION_CHANGED';
ALTER TYPE "ChangeEventAction" ADD VALUE IF NOT EXISTS 'REQUIREMENT_DEFINITION_CHANGED';
