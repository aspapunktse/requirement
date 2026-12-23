import { getActingUser } from "@/lib/acting-user";
import { readBusinessServiceFor } from "@/lib/business-services";
import { readRecoveryFor } from "@/lib/business-service-recovery";
import { loadServiceRegister } from "@/lib/business-service-register";
import { ServiceRegister } from "./ServiceRegister";
import type { PanelSection } from "./ServicePanel";
import { accessState } from "@/components/access/access-state";

const SECTIONS: PanelSection[] = ["service", "plan", "exercises"];

/**
 * The Business Service register (#650, #652; design proposal A): the services the acting User may read, how well each is tested,
 * the one in `?selected=` open beside them (on the section in `?section=`), the System view and the User's tasks. A service the User
 * may not read is simply not selected, as if it did not exist. It sits under Systems and has no main-navigation item of its own.
 */
export default async function BusinessServicesPage({ searchParams }: PageProps<"/systems/business-services">) {
  const user = await getActingUser();
  if (!user) return accessState({ page: "business-services", state: "no-user" });

  const params = await searchParams;
  const requested = typeof params.selected === "string" ? params.selected : null;
  const section = SECTIONS.find((entry) => entry === params.section) ?? "service";
  const register = await loadServiceRegister(user);
  const known = requested !== null && register.items.some((item) => item.id === requested);
  const selected = known ? await readBusinessServiceFor(user, requested) : null;
  const recovery = selected ? await readRecoveryFor(user, selected.id) : null;

  return (
    <ServiceRegister
      key={user.id}
      items={register.items}
      tasks={register.tasks}
      systemRows={register.systemRows}
      systems={register.systems}
      selected={selected}
      recovery={recovery}
      initialSection={section}
      handed={params.saved === "handed"}
    />
  );
}
