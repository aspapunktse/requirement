-- Export packs were recorded as AUDIT_PLAN_CHANGED until they got their own action (#684). The one wording they were written in is matched
-- from start to end, so an override event whose reason quotes a pack's line stays as it is. The recipient is free text and may hold newlines.
UPDATE "ChangeEvent"
SET "action" = 'AUDIT_PACK_EXPORTED'
WHERE "action" = 'AUDIT_PLAN_CHANGED'
  AND "systemId" IS NULL
  AND "detail" ~ '^Audit Plan [0-9]+, revision [0-9]+: export pack built with [0-9]+ signed-off Workpapers?( for .+)?( \((Certification audit|Surveillance audit|Customer audit|Other)\))?$';
