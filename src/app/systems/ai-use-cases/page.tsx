import { getActingUser } from "@/lib/acting-user";
import { loadAiRegister } from "@/lib/ai-use-case-register";
import { parseRegisterQuery } from "@/lib/ai-use-case-register-rules";
import { GroupView } from "./GroupView";
import { RegisterShell } from "./RegisterShell";
import { RegisterView } from "./RegisterView";
import { SystemView } from "./SystemView";
import { selectedDetail } from "./UseCaseDetailPanel";
import { accessState } from "@/components/access/access-state";

/**
 * The AI use cases (#656): the register (design proposal A), the System view (proposal C) and the AI Review Group. The view,
 * filters and selection are in the address. A use case or System the User can't see is not selected, as if it did not exist. No
 * main-navigation item: it sits under Systems.
 */
export default async function AiUseCasesPage({ searchParams }: PageProps<"/systems/ai-use-cases">) {
  const user = await getActingUser();
  if (!user) return accessState({ page: "ai-use-cases", state: "no-user" });

  const query = parseRegisterQuery(await searchParams);
  const data = await loadAiRegister(user);
  const picked = data.items.find((item) => item.id === query.selected) ?? null;

  let content;
  if (query.view === "system") {
    const systemId = data.systems.find((system) => system.id === (query.system ?? picked?.systemId))?.id ?? (query.system ? null : (data.systems[0]?.id ?? null));
    const selected = picked && picked.systemId === systemId ? picked.id : null;
    content = (
      <SystemView
        systems={data.systems}
        items={data.items}
        systemId={systemId}
        selected={selected}
        groupSet={data.groupSet}
        detail={selectedDetail(user, selected, "Pick a use case above to see its decision, change it or read its history.")}
      />
    );
  } else if (query.view === "group") {
    content = <GroupView groupName={data.groupName} isAdmin={user.role === "ADMIN"} isGroupMember={data.isGroupMember} items={data.items} />;
  } else {
    const selected = picked?.id ?? null;
    content = (
      <RegisterView
        items={data.items}
        canRegister={data.systems.some((system) => system.canRegister)}
        state={query.state}
        tier={query.tier}
        selected={selected}
        detail={selectedDetail(user, selected, "Pick a use case in the register to see its review and record.")}
      />
    );
  }

  return (
    <RegisterShell view={query.view} data={data}>
      {content}
    </RegisterShell>
  );
}
