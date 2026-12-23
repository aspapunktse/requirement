import { canSeeDraftFrameworks } from "@/lib/frameworks";
import { loadRegulatoryChangeImpact } from "@/lib/regulatory-change-impact";
import { readRegulatoryChangeFor } from "@/lib/regulatory-changes";
import type { UserRole } from "@prisma/client";
import { ChangeDetail } from "./ChangeDetail";

/** Loads one change and its impact preview for the panel beside the register or in the Framework Owner view (#632). */
export async function ChangeDetailPanel({ user, changeId }: { user: { id: string; role: UserRole }; changeId: string }) {
  let loaded;
  try {
    const change = await readRegulatoryChangeFor(user, changeId);
    loaded = change && { change, preview: change.linkedVersion?.visible ? await loadRegulatoryChangeImpact(user, changeId) : null };
  } catch (error) {
    console.error(error);
    return (
      <p role="alert" className="rc-err">
        Could not load this change. Reload the page to try again.
      </p>
    );
  }
  if (!loaded) return <p className="hc-empty">This change isn&apos;t available.</p>;
  return <ChangeDetail key={changeId} change={loaded.change} preview={loaded.preview} canStartDraft={canSeeDraftFrameworks(user)} />;
}
