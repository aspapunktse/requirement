import type { HomeTask } from "@/components/home-types";

/** The order of the Home task lists, shared by today's Home and the new one (#721). */

const TONE_RANK: Record<string, number> = { danger: 0, warn: 1, accent: 2, success: 3, neutral: 4 };

export type TaskSort = "lane" | "new" | "old";

/** The tasks that match the filters, in the chosen order; `ids` are a pressed stat card's tasks. Exported for the tests. */
export function visibleTasks(tasks: HomeTask[], filters: { kind: string; ids?: string[]; q: string; sort: TaskSort }): HomeTask[] {
  const q = filters.q.trim().toLowerCase();
  const ids = filters.ids && new Set(filters.ids);
  let list = tasks.filter((task) => (!filters.kind || task.kind === filters.kind) && (!ids || ids.has(task.id)));
  if (q) list = list.filter((task) => `${task.kind} ${task.title} ${task.subtitle ?? ""} ${task.status}`.toLowerCase().includes(q));
  // A task with no date sorts last in every order.
  const byDays = (direction: 1 | -1) => (a: HomeTask, b: HomeTask) =>
    a.days === null || b.days === null ? Number(a.days === null) - Number(b.days === null) : direction * (a.days - b.days);
  if (filters.sort === "new") return [...list].sort(byDays(1));
  if (filters.sort === "old") return [...list].sort(byDays(-1));
  // By urgency, a Risk Owner's own Risks (`ownRisk`) come before everything else in their lane (#699).
  return [...list].sort((a, b) => Number(b.ownRisk ?? false) - Number(a.ownRisk ?? false) || (TONE_RANK[a.tone] ?? 9) - (TONE_RANK[b.tone] ?? 9) || byDays(-1)(a, b));
}
