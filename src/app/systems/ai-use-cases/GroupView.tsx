import Link from "next/link";
import { NO_AI_GROUP_TEXT } from "@/lib/ai-use-case-rules";
import { laneOf, registerHref } from "@/lib/ai-use-case-register-rules";
import type { UseCaseListItem } from "@/lib/ai-use-cases";
import { StateChip, TierChip } from "./chips";

const TRIGGERS = ["Model reference", "Data categories (order and letter case don't count)", "Information Types", "Risk tier"];
const LOGGED = ["Name", "Intended use", "Human oversight", "Owner"];

/** The "AI Review Group" tab (#656): which group decides, what sends a use case back, and what waits for the viewer. */
export function GroupView({
  groupName,
  isAdmin,
  isGroupMember,
  items,
}: {
  groupName: string | null;
  isAdmin: boolean;
  isGroupMember: boolean;
  items: UseCaseListItem[];
}) {
  const waiting = items.filter((item) => item.canDecide);
  return (
    <div className="ai-cols">
      <div className="ai-stack">
        <section className="hc-card" aria-labelledby="ai-group-h">
          <div className="hc-card-h">
            <h2 id="ai-group-h">Who decides</h2>
            <p>App Setting, Admin only</p>
          </div>
          <div className="hc-card-b ai-sec">
            {groupName === null ? (
              <p className="ai-note">{NO_AI_GROUP_TEXT}</p>
            ) : (
              <p>
                The AI Review Group is <b>{groupName}</b>. {isGroupMember ? "You are a member." : "You are not a member."} A member decides
                unless they own the use case or its System. Decisions already taken keep the name of the group that took them.
              </p>
            )}
            {isAdmin && (
              <p>
                <Link href="/admin/settings">Choose the AI Review Group in Settings</Link>
              </p>
            )}
          </div>
        </section>
        <section className="hc-card" aria-labelledby="ai-back-h">
          <div className="hc-card-h">
            <h2 id="ai-back-h">What sends a use case back</h2>
            <p>Reassessment</p>
          </div>
          <div className="hc-card-b ai-sec">
            <dl className="ai-kv">
              <dt>Back to pending review</dt>
              <dd>{TRIGGERS.join(", ")}</dd>
              <dt>Only logged</dt>
              <dd>{LOGGED.join(", ")}</dd>
            </dl>
            <p className="ai-note">A Prohibited use case can be recorded, so it is in the register, but it can only be rejected.</p>
            <p className="ai-note">None of this changes a System&apos;s ATO.</p>
          </div>
        </section>
      </div>
      <section className="hc-card" aria-labelledby="ai-wait-h">
        <div className="hc-card-h">
          <h2 id="ai-wait-h">Waiting for you</h2>
          <p>{waiting.length} you can decide</p>
        </div>
        {waiting.length === 0 ? (
          <p className="ai-empty">{isGroupMember ? "Nothing is waiting for you." : "Only members of the AI Review Group decide AI use cases."}</p>
        ) : (
          <ul className="ai-rows">
            {waiting.map((item) => (
              <li key={item.id}>
                <Link href={registerHref({ selected: item.id })}>
                  <span className="ai-row-t">
                    <b>{item.name}</b>
                    <small>
                      {item.systemName} · {item.ownerName}
                    </small>
                  </span>
                  <span className="ai-row-side">
                    <TierChip tier={item.riskTier} />
                    <StateChip lane={laneOf(item)} />
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
