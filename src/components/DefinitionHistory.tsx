import { DEFINITION_FIELD_LABEL, type DefinitionRevisionView, type FieldValue } from "@/lib/definition-fields";

const KIND_LABEL = { SUBSTANTIVE: "Substantive", COSMETIC: "Cosmetic" } as const;

const dateFormat = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

/** The anchor a link to one revision uses (the System's Assessment note links here). */
export const revisionAnchor = (id: string) => `revision-${id}`;

function earlier(value: FieldValue) {
  if (value === null || (Array.isArray(value) && value.length === 0)) return <em>(empty)</em>;
  if (Array.isArray(value)) {
    return (
      <ul className="list-disc pl-5">
        {value.map((line, index) => (
          <li key={index}>{line}</li>
        ))}
      </ul>
    );
  }
  return <span className="whitespace-pre-line">{value}</span>;
}

/**
 * The history of a Control's or Requirement's definition (#46): each edit to its text with who made it, when, whether the
 * editor marked it substantive or cosmetic, and the text it replaced. Newest first, as handed in. Shows only what the edits
 * replaced; the current text is on the page itself.
 */
export function DefinitionHistory({ revisions, subject }: { revisions: DefinitionRevisionView[]; subject: string }) {
  if (revisions.length === 0) {
    return <p className="text-sm text-rg-muted">No changes to the definition of {subject} are recorded yet.</p>;
  }
  return (
    <ol aria-label={`Definition history of ${subject}`} className="flex flex-col gap-3">
      {revisions.map((revision) => (
        <li key={revision.id} id={revisionAnchor(revision.id)} className="rounded border border-rg-line p-3 text-sm">
          <div className="flex flex-wrap items-baseline gap-2">
            <b>{dateFormat.format(new Date(revision.changedAt))}</b>
            <span className="text-rg-muted">by {revision.changedByName ?? "a person no longer in the system"}</span>
            <span className="ml-auto rounded border border-rg-line px-2 text-xs">{KIND_LABEL[revision.kind]}</span>
          </div>
          <dl className="mt-2 flex flex-col gap-2">
            {Object.entries(revision.previous).map(([field, value]) => (
              <div key={field}>
                <dt className="text-xs font-semibold uppercase text-rg-muted">Earlier {DEFINITION_FIELD_LABEL[field] ?? field}</dt>
                <dd>{earlier(value)}</dd>
              </div>
            ))}
          </dl>
        </li>
      ))}
    </ol>
  );
}
