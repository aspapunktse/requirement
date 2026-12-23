import type { RegulatoryChangeListItem } from "@/lib/regulatory-changes";

/**
 * The Regulatory Change register and the Framework Owner view (#632): lanes, filters, counts and the page's URLs. Pure and client-safe.
 * Whether a change is overdue is decided by `isOverdue` on the server and arrives on the item; nothing here compares dates. Every count
 * is over the items given, so only changes the viewer may read are ever counted.
 */

export type ChangeState = Pick<RegulatoryChangeListItem, "status" | "closedAt" | "overdue">;

export type Lane = "overdue" | "decision" | "publication" | "closed";
export type ChangeFilter = Exclude<Lane, "closed">;

export const LANES: { key: Lane; title: string; note: string }[] = [
  { key: "overdue", title: "Overdue", note: "Open past the action deadline" },
  { key: "decision", title: "Needs a decision", note: "Applies or Not applicable is still open" },
  { key: "publication", title: "Waiting for publication", note: "Applies; closes when the version is published" },
  { key: "closed", title: "Closed", note: "Not applicable, or published" },
];

export const FILTERS = LANES.filter((lane): lane is (typeof LANES)[number] & { key: ChangeFilter } => lane.key !== "closed");

export const isOpenChange = (change: ChangeState) => change.closedAt === null;

/** What a filter and a count match: an overdue change also matches what it is still waiting for. */
export function matchesFilter(change: ChangeState, filter: ChangeFilter): boolean {
  if (filter === "overdue") return change.overdue;
  return isOpenChange(change) && change.status === (filter === "decision" ? "AWAITING_DECISION" : "APPLIES");
}

/** The one lane a change sits in when nothing is filtered. */
export function laneOf(change: ChangeState): Lane {
  if (!isOpenChange(change)) return "closed";
  if (change.overdue) return "overdue";
  return change.status === "AWAITING_DECISION" ? "decision" : "publication";
}

export function countChanges(items: ChangeState[]) {
  const count = (filter: ChangeFilter) => items.filter((item) => matchesFilter(item, filter)).length;
  return { open: items.filter(isOpenChange).length, overdue: count("overdue"), decision: count("decision"), publication: count("publication") };
}

/** The lanes to show: all four, or the filtered one with everything it matches. */
export function lanesFor<T extends ChangeState>(items: T[], filter: ChangeFilter | null) {
  return LANES.filter((lane) => !filter || lane.key === filter).map((lane) => ({
    ...lane,
    items: items.filter((item) => (filter ? matchesFilter(item, filter) : laneOf(item) === lane.key)),
  }));
}

export type OpenGroup = { id: string; name: string } & ReturnType<typeof countChanges>;

/** The open changes counted per Framework or per change owner, by name. Groups with nothing open are left out. */
export function openCountsBy(items: RegulatoryChangeListItem[], by: "framework" | "owner"): OpenGroup[] {
  const groups = new Map<string, { name: string; items: RegulatoryChangeListItem[] }>();
  for (const item of items.filter(isOpenChange)) {
    const id = by === "framework" ? item.frameworkId : item.ownerId;
    const group = groups.get(id) ?? { name: by === "framework" ? item.frameworkLabel : item.ownerName, items: [] };
    group.items.push(item);
    groups.set(id, group);
  }
  return [...groups]
    .map(([id, group]) => ({ id, name: group.name, ...countChanges(group.items) }))
    .sort((a, b) => a.name.localeCompare(b.name) || a.id.localeCompare(b.id));
}

export const REGISTER_PATH = "/frameworks/regulatory-changes";
export const VIEWS = ["register", "open", "frameworks"] as const;
export type View = (typeof VIEWS)[number];
export const OWNER_TABS = ["diff", "changes"] as const;
export type OwnerTab = (typeof OWNER_TABS)[number];

/** What the address holds, so a link reopens the same view and selection. */
export type RegisterQuery = {
  view?: View;
  filter?: ChangeFilter | null;
  framework?: string | null;
  owner?: string | null;
  selected?: string | null;
  tab?: OwnerTab;
  draft?: string | null;
};

export function registerHref({ view, filter, framework, owner, selected, tab, draft }: RegisterQuery): string {
  const params = new URLSearchParams();
  if (view && view !== "register") params.set("view", view);
  if (filter) params.set("filter", filter);
  if (framework) params.set("framework", framework);
  if (owner) params.set("owner", owner);
  if (tab && tab !== "diff") params.set("tab", tab);
  if (draft) params.set("draft", draft);
  if (selected) params.set("selected", selected);
  const query = params.toString();
  return query ? `${REGISTER_PATH}?${query}` : REGISTER_PATH;
}

export function parseRegisterQuery(params: Record<string, string | string[] | undefined>) {
  const one = (key: string) => (typeof params[key] === "string" && params[key] !== "" ? (params[key] as string) : null);
  return {
    view: VIEWS.find((view) => view === one("view")) ?? "register",
    filter: FILTERS.find((filter) => filter.key === one("filter"))?.key ?? null,
    framework: one("framework"),
    owner: one("owner"),
    selected: one("selected"),
    tab: OWNER_TABS.find((tab) => tab === one("tab")) ?? "diff",
    draft: one("draft"),
  };
}
