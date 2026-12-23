import Link from "next/link";
import { getActingUser } from "@/lib/acting-user";
import { loadAiRegister } from "@/lib/ai-use-case-register";
import { NO_AI_GROUP_TEXT } from "@/lib/ai-use-case-rules";
import { SystemPane } from "@/app/systems/ai-use-cases/SystemView";
import { selectedDetail } from "@/app/systems/ai-use-cases/UseCaseDetailPanel";
import "@/app/home/home.css";
import "@/app/systems/ai-use-cases/ai-use-cases.css";
import { accessState } from "@/components/access/access-state";

/**
 * A System's AI use cases (#654, in the picked style #656): its ATO beside its use cases, the one in `?selected=` below. They never
 * affect the ATO. A System that doesn't exist or can't be seen reads the same.
 */
export default async function SystemAiUseCasesPage({ params, searchParams }: PageProps<"/systems/[id]/ai-use-cases">) {
  const { id } = await params;
  const user = await getActingUser();
  if (!user) return accessState({ page: "system-ai", state: "no-user" });

  const data = await loadAiRegister(user);
  const system = data.systems.find((entry) => entry.id === id);
  if (!system) {
    return accessState({ page: "system-ai", state: "unavailable", user, thing: "System", title: "System not found", back: { href: "/systems", label: "Back to the Systems list" } });
  }
  const requested = (await searchParams).selected;
  const selected = data.items.find((item) => item.id === requested && item.systemId === system.id)?.id ?? null;
  const base = `/systems/${system.id}/ai-use-cases`;

  return (
    <div className="hc ai ai-narrow" data-page-id="SYSTEM_AI_USE_CASES">
      <p>
        <Link href="/systems/ai-use-cases">AI use cases</Link>
      </p>
      <h1>AI use cases on {system.name}</h1>
      {!data.groupSet && <p className="ai-note">{NO_AI_GROUP_TEXT}</p>}
      <SystemPane
        system={system}
        items={data.items}
        selected={selected}
        hrefFor={(useCaseId) => `${base}?selected=${encodeURIComponent(useCaseId)}`}
        detail={selectedDetail(user, selected, "Pick a use case above to see its decision, change it or read its history.")}
      />
    </div>
  );
}
