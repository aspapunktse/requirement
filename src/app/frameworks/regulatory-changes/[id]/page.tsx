import Link from "next/link";
import { notFound } from "next/navigation";
import { getActingUser } from "@/lib/acting-user";
import { canSeeDraftFrameworks } from "@/lib/frameworks";
import { loadRegulatoryChangeImpact } from "@/lib/regulatory-change-impact";
import { registerHref } from "@/lib/regulatory-change-register-rules";
import { readRegulatoryChangeFor } from "@/lib/regulatory-changes";
import { ChangeDetail } from "../ChangeDetail";
import "@/app/home/home.css";
import "../regulatory-changes.css";
import { accessState } from "@/components/access/access-state";

/** One Regulatory Change on its own page, the deep link target (#632). One the acting User may not read is a 404. */
export default async function RegulatoryChangePage({ params }: PageProps<"/frameworks/regulatory-changes/[id]">) {
  const user = await getActingUser();
  if (!user) return accessState({ page: "regulatory-changes", state: "no-user" });
  const change = await readRegulatoryChangeFor(user, (await params).id);
  if (!change) notFound();
  const preview = change.linkedVersion?.visible ? await loadRegulatoryChangeImpact(user, change.id) : null;

  return (
    <div className="hc rc rc-single">
      <p className="rc-muted">
        <Link href={registerHref({ selected: change.id })}>Regulatory changes</Link>
      </p>
      <h1>{change.title}</h1>
      <section className="hc-card">
        <div className="hc-card-b">
          <ChangeDetail key={change.id} change={change} preview={preview} canStartDraft={canSeeDraftFrameworks(user)} headed={false} expanded />
        </div>
      </section>
    </div>
  );
}
