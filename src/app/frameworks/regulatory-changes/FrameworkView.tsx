import Link from "next/link";
import { countChanges, openCountsBy, registerHref, type OwnerTab } from "@/lib/regulatory-change-register-rules";
import type { FrameworkViewData } from "@/lib/regulatory-change-register";
import { ImpactPreview } from "./ImpactPreview";
import { StateChip, dueText } from "./StateChip";

const versionState = (status: "DRAFT" | "PUBLISHED") => (status === "DRAFT" ? "Draft" : "Published");

/**
 * The Framework Owner view (#632, design proposal C): Framework cards (the viewer's own first), then the picked one's Version diff
 * (the Framework beside a Draft that supersedes it) or its Changes, each expandable (`detail` is the expanded one).
 */
export function FrameworkView({
  data,
  tab,
  selected,
  showOwners,
  canStartDraft,
  detail,
}: {
  data: FrameworkViewData;
  tab: OwnerTab;
  selected: string | null;
  /** Compliance Managers and Admins also see the open counts per change owner. */
  showOwners: boolean;
  canStartDraft: boolean;
  detail: React.ReactNode;
}) {
  const { cards, items, picked, drafts, draftId } = data;
  if (!picked) return <p className="hc-empty">There are no Frameworks you can see.</p>;
  const changes = items.filter((item) => item.frameworkId === picked.id);
  const link = (next: { tab?: OwnerTab; draft?: string | null; selected?: string | null }) =>
    registerHref({ view: "frameworks", framework: picked.id, tab, draft: draftId === drafts[0]?.id ? null : draftId, ...next });

  return (
    <div className="rc-stack">
      <section aria-label="Frameworks">
        <ul className="rc-cards">
          {cards.map((card) => {
            const counts = countChanges(items.filter((item) => item.frameworkId === card.id));
            return (
              <li key={card.id}>
                <Link href={registerHref({ view: "frameworks", framework: card.id, tab })} scroll={false} aria-current={card.id === picked.id ? "true" : undefined}>
                  <span>
                    {card.mine && <em>Yours</em>} <b>{card.label}</b>
                  </span>
                  <small>
                    {versionState(card.status)} · Framework Owner: {card.ownerName ?? "none"}
                  </small>
                  <small>
                    {counts.open === 0 ? "Nothing open" : `${counts.open} open`}
                    {counts.overdue > 0 && <span className="late"> · {counts.overdue} overdue</span>}
                    {counts.decision > 0 && ` · ${counts.decision} to decide`}
                  </small>
                </Link>
              </li>
            );
          })}
        </ul>
        {showOwners && (
          <p className="rc-owners">
            Open per owner:{" "}
            {openCountsBy(items, "owner").map((group) => (
              <Link key={group.id} className="hc-btn" href={registerHref({ owner: group.id })}>
                {group.name} {group.open}
                {group.overdue > 0 ? ` · ${group.overdue} overdue` : ""}
              </Link>
            ))}
            {openCountsBy(items, "owner").length === 0 && "nothing open"}
          </p>
        )}
      </section>

      <section className="hc-card" aria-label={picked.label}>
        <nav className="hc-tabs" aria-label="Framework views">
          <Link href={link({ tab: "diff", selected: null })} scroll={false} aria-current={tab === "diff" ? "page" : undefined}>
            Version diff
          </Link>
          <Link href={link({ tab: "changes" })} scroll={false} aria-current={tab === "changes" ? "page" : undefined}>
            Changes <span className="n">{changes.length}</span>
          </Link>
        </nav>
        <div className="hc-card-b">
          {tab === "diff" ? (
            <Diff data={data} canStartDraft={canStartDraft} />
          ) : changes.length === 0 ? (
            <p className="rc-muted">No Regulatory Change you can see has been recorded against this Framework.</p>
          ) : (
            <ul className="rc-changes">
              {changes.map((item) => {
                const open = item.id === selected;
                return (
                  <li key={item.id}>
                    <Link href={link({ selected: open ? null : item.id })} scroll={false} aria-expanded={open}>
                      <span className="rc-row-t">
                        <b>{item.title}</b>
                        <small>owner {item.ownerName}</small>
                      </span>
                      <span className="rc-row-side">
                        <StateChip change={item} />
                        <small className={item.overdue ? "late" : undefined}>{dueText(item)}</small>
                      </span>
                    </Link>
                    {open && <div className="rc-expanded">{detail}</div>}
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </section>
    </div>
  );
}

function Diff({ data, canStartDraft }: { data: FrameworkViewData; canStartDraft: boolean }) {
  const { picked, drafts, draftId, diff, explainedBy } = data;
  const draft = drafts.find((entry) => entry.id === draftId);
  return (
    <div className="rc-stack">
      <div className="rc-versions">
        <div>
          <b>{picked!.label}</b>
          <small>{versionState(picked!.status)}</small>
        </div>
        <span aria-hidden="true">→</span>
        <div className="draft">
          <b>{draft?.label ?? "No Draft"}</b>
          <small>{draft ? "Draft, not yet published" : "Nothing to compare"}</small>
        </div>
      </div>

      {drafts.length > 1 && (
        <nav className="rc-owners" aria-label="Draft to compare">
          Compare with:
          {drafts.map((entry) => (
            <Link
              key={entry.id}
              className="hc-btn"
              href={registerHref({ view: "frameworks", framework: picked!.id, draft: entry.id })}
              scroll={false}
              aria-current={entry.id === draftId ? "true" : undefined}
            >
              {entry.label}
            </Link>
          ))}
        </nav>
      )}

      {!draft && (
        <p className="rc-note">
          There is no Draft you can see that supersedes {picked!.label}.{" "}
          {canStartDraft && <Link href="/frameworks/new">New Framework</Link>}
        </p>
      )}

      {diff && (
        <>
          <p>
            <b>Open changes that link this Draft: </b>
            {explainedBy.length === 0
              ? "none"
              : explainedBy.map((change, index) => (
                  <span key={change.id}>
                    {index > 0 && ", "}
                    <Link href={registerHref({ view: "frameworks", framework: picked!.id, tab: "changes", selected: change.id })}>{change.title}</Link>
                  </span>
                ))}
          </p>
          <ImpactPreview preview={diff} reachTitle="What the Draft would reach" />
        </>
      )}
    </div>
  );
}
