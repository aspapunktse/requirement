import { notFound } from "next/navigation";
import { Suspense } from "react";
import { getActingUser } from "@/lib/acting-user";
import { canSeeDraftFrameworks } from "@/lib/frameworks";
import { loadFrameworkView, loadRegister } from "@/lib/regulatory-change-register";
import { countChanges, parseRegisterQuery } from "@/lib/regulatory-change-register-rules";
import { ChangeDetailPanel } from "./ChangeDetailPanel";
import { FrameworkView } from "./FrameworkView";
import { OpenView } from "./OpenView";
import { RegisterShell } from "./RegisterShell";
import { RegisterView } from "./RegisterView";
import { accessState } from "@/components/access/access-state";

/**
 * The Regulatory Changes (#632): the register (design proposal A), the open counts per Framework and owner, and the Framework Owner
 * view (proposal C). The view, filter and selection are in the address. A change the User may not read is not selected, as if it did
 * not exist; the Framework Owner view is refused to a User it isn't offered to. No main-navigation item: it sits under Frameworks.
 */
export default async function RegulatoryChangesPage({ searchParams }: PageProps<"/frameworks/regulatory-changes">) {
  const user = await getActingUser();
  if (!user) return accessState({ page: "regulatory-changes", state: "no-user" });

  const query = parseRegisterQuery(await searchParams);
  const register = await loadRegister(user);
  const selected = register.items.some((item) => item.id === query.selected) ? query.selected : null;
  // Loaded on demand, for the selected change only.
  const detail = selected ? (
    <Suspense
      key={`${user.id}:${selected}`}
      fallback={
        <p role="status" className="rc-muted">
          Loading the change…
        </p>
      }
    >
      <ChangeDetailPanel user={user} changeId={selected} />
    </Suspense>
  ) : (
    <p className="hc-empty">Pick a change in the register to decide it and see what it would reach.</p>
  );

  let content;
  if (query.view === "frameworks") {
    const data = await loadFrameworkView(user, query);
    if (!data) notFound();
    content = (
      <FrameworkView
        data={data}
        tab={query.tab}
        selected={selected}
        showOwners={user.role === "COMPLIANCE_MANAGER" || user.role === "ADMIN"}
        canStartDraft={canSeeDraftFrameworks(user)}
        detail={detail}
      />
    );
  } else if (query.view === "open") {
    content = <OpenView items={register.items} frameworkOwners={register.frameworkOwners} />;
  } else {
    content = (
      <RegisterView
        items={register.items}
        canCreate={register.canCreate}
        filter={query.filter}
        framework={query.framework}
        owner={query.owner}
        selected={selected}
        detail={detail}
      />
    );
  }

  return (
    <RegisterShell view={query.view} total={register.items.length} openCount={countChanges(register.items).open} canOpenFrameworkView={register.canOpenFrameworkView}>
      {content}
    </RegisterShell>
  );
}
