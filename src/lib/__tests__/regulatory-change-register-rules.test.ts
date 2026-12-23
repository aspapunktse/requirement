import { describe, expect, it } from "vitest";
import { countChanges, laneOf, lanesFor, matchesFilter, openCountsBy, parseRegisterQuery, registerHref } from "@/lib/regulatory-change-register-rules";
import type { RegulatoryChangeListItem } from "@/lib/regulatory-changes";

const item = (id: string, over: Partial<RegulatoryChangeListItem> = {}): RegulatoryChangeListItem => ({
  id,
  title: id,
  frameworkId: "f1",
  frameworkLabel: "Framework one",
  ownerId: "u1",
  ownerName: "Ada",
  status: "AWAITING_DECISION",
  actionDeadline: "2099-01-01",
  closedAt: null,
  overdue: false,
  ...over,
});

const items = [
  item("decide"),
  item("late-decide", { overdue: true }),
  item("late-applies", { status: "APPLIES", overdue: true, frameworkId: "f2", frameworkLabel: "Framework two", ownerId: "u2", ownerName: "Bo" }),
  item("waiting", { status: "APPLIES" }),
  item("not-applicable", { status: "NOT_APPLICABLE", closedAt: "2026-01-01T00:00:00Z" }),
  item("published", { status: "APPLIES", closedAt: "2026-01-01T00:00:00Z" }),
];
const ids = (rows: { id: string }[]) => rows.map((row) => row.id);

describe("Regulatory Change register rules (#632)", () => {
  it("puts each change in exactly one lane when unfiltered", () => {
    expect(items.map(laneOf)).toEqual(["decision", "overdue", "overdue", "publication", "closed", "closed"]);
    expect(lanesFor(items, null).flatMap((lane) => ids(lane.items)).sort()).toEqual(ids(items).sort());
  });

  it("shows every match of a filter, an overdue one included, and counts the same way", () => {
    expect(ids(lanesFor(items, "decision")[0].items)).toEqual(["decide", "late-decide"]);
    expect(lanesFor(items, "decision")).toHaveLength(1);
    expect(ids(lanesFor(items, "publication")[0].items)).toEqual(["late-applies", "waiting"]);
    expect(countChanges(items)).toEqual({ open: 4, overdue: 2, decision: 2, publication: 2 });
    expect(matchesFilter(items[5], "publication")).toBe(false);
  });

  it("counts the open changes per Framework and per owner", () => {
    expect(openCountsBy(items, "framework")).toEqual([
      { id: "f1", name: "Framework one", open: 3, overdue: 1, decision: 2, publication: 1 },
      { id: "f2", name: "Framework two", open: 1, overdue: 1, decision: 0, publication: 1 },
    ]);
    expect(openCountsBy(items, "owner").map((group) => [group.name, group.open])).toEqual([["Ada", 3], ["Bo", 1]]);
    expect(openCountsBy([items[4]], "owner")).toEqual([]);
  });

  it("writes the view and selection into the address and reads them back", () => {
    expect(registerHref({})).toBe("/frameworks/regulatory-changes");
    const href = registerHref({ view: "frameworks", framework: "f1", tab: "changes", selected: "c1" });
    const params = Object.fromEntries(new URL(href, "http://x").searchParams);
    expect(parseRegisterQuery(params)).toMatchObject({ view: "frameworks", framework: "f1", tab: "changes", selected: "c1", filter: null });
    expect(parseRegisterQuery({ view: "nonsense", filter: "closed", tab: ["a"] })).toMatchObject({ view: "register", filter: null, tab: "diff" });
  });
});
