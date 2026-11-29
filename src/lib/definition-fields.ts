import type { DefinitionChangeKind } from "@prisma/client";

/**
 * The pure side of definition history (#46, CONTEXT.md "Definition Revision"): which fields are a definition, what a save changed,
 * and the plain shape of a revision the pages show. No Prisma client, so a client component can import it.
 */

/** The Control fields whose text is its definition. Category, the mandatory flag, scoping and the owner are not. */
export const CONTROL_DEFINITION_FIELDS = ["title", "description", "question", "intent", "examples"] as const;
export const REQUIREMENT_DEFINITION_FIELDS = ["title", "text"] as const;

/** Plain-language names of the fields, for Change Events and the history. */
export const DEFINITION_FIELD_LABEL: Record<string, string> = {
  title: "title",
  description: "description",
  question: "Self-Assessment Question",
  intent: "Intent",
  examples: "Examples",
  text: "text",
};

export type FieldValue = string | string[] | null;

/**
 * The fields of `fields` whose value differs between `before` and `after` (a field `after` doesn't set, `undefined`, is unchanged),
 * and the earlier values of those fields. An empty `changed` means the save changed no definition text.
 */
export function diffDefinition<F extends string>(
  fields: readonly F[],
  before: Record<string, FieldValue>,
  after: Partial<Record<string, FieldValue | undefined>>,
): { changed: F[]; previous: Record<string, FieldValue> } {
  const changed: F[] = [];
  const previous: Record<string, FieldValue> = {};
  for (const field of fields) {
    const next = after[field];
    if (next === undefined) continue;
    const was = before[field];
    const same = Array.isArray(was) && Array.isArray(next) ? was.length === next.length && was.every((value, index) => value === next[index]) : was === next;
    if (!same) {
      changed.push(field);
      previous[field] = was;
    }
  }
  return { changed, previous };
}

/** One Definition Revision as a page shows it: plain data. `previous` holds only the fields the edit replaced, their earlier values. */
export type DefinitionRevisionView = {
  id: string;
  kind: DefinitionChangeKind;
  /** ISO timestamp. */
  changedAt: string;
  /** Null when the person was deleted since. */
  changedByName: string | null;
  previous: Record<string, FieldValue>;
};

/** A revision row (Prisma's JSON `previous` and all) as the plain view. `previous` is written by this app only: strings, string lists or null. */
export function toRevisionView(row: { id: string; kind: DefinitionChangeKind; changedAt: Date | string; previous: unknown; changedBy: { name: string } | null }): DefinitionRevisionView {
  return { id: row.id, kind: row.kind, changedAt: new Date(row.changedAt).toISOString(), changedByName: row.changedBy?.name ?? null, previous: row.previous as Record<string, FieldValue> };
}
