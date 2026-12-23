import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { CheckUpListRow } from "@/lib/check-up-list";
import { CheckUpsShell } from "../CheckUpsShell";
import { DetailHeading } from "../DetailHeading";
import { dueText } from "../check-up-list-logic";

const segment = vi.hoisted(() => ({ value: "c1" as string | null }));
vi.mock("next/navigation", () => ({ useSelectedLayoutSegment: () => segment.value }));
vi.mock("next/link", () => ({
  default: ({ href, children, onClick, ...rest }: { href: string; children: React.ReactNode } & React.AnchorHTMLAttributes<HTMLAnchorElement>) => (
    <a
      href={href}
      {...rest}
      onClick={(event) => {
        event.preventDefault();
        onClick?.(event);
      }}
    >
      {children}
    </a>
  ),
}));

const row = (id: string, extra: Partial<CheckUpListRow>): CheckUpListRow => ({
  id,
  code: id.toUpperCase(),
  title: `Control ${id}`,
  target: "Jira",
  auditTitle: "Audit",
  dueDate: "2026-01-10",
  daysLeft: 3,
  recipient: { name: "Rita" },
  answered: false,
  withdrawn: false,
  outcome: null,
  open: true,
  overdue: false,
  ...extra,
});
const rows = [
  row("c1", {}),
  row("c2", { overdue: true, daysLeft: -2 }),
  row("c3", { answered: true, open: false }),
  row("c4", { answered: true, open: false, outcome: "NONCONFORMITY" }),
  row("c5", { withdrawn: true, open: false }),
];

const links = () => screen.queryAllByRole("link").map((a) => a.getAttribute("href"));
const stat = (name: RegExp) => within(screen.getByRole("region", { name: "Filter Check-ups" })).getByRole("button", { name });

afterEach(() => {
  cleanup();
  segment.value = "c1";
});

describe("CheckUpsShell (#506)", () => {
  it("lists a recipient's Check-ups with their state, marks the selected one and counts the answered", () => {
    render(<CheckUpsShell list={{ seesAll: false, rows }}>detail</CheckUpsShell>);
    expect(screen.getByRole("heading", { name: "Your Check-ups" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /C1 Control c1/ })).toHaveAttribute("aria-current", "true");
    expect(screen.getByRole("link", { name: /C2 Control c2/ })).not.toHaveAttribute("aria-current");
    expect(screen.getByRole("link", { name: /C2 Control c2/ })).toHaveTextContent("2 days late");
    expect(screen.getByRole("link", { name: /C4 Control c4/ })).toHaveTextContent("Nonconformity");
    expect(screen.getByRole("link", { name: /C5 Control c5/ })).toHaveTextContent("Withdrawn");
    expect(screen.getByRole("img", { name: "2 of 4 Check-ups answered" })).toBeInTheDocument();
    expect(screen.queryByText(/Rita/)).not.toBeInTheDocument();
  });

  it("filters with the stat cards without touching what is typed beside the list", async () => {
    const user = userEvent.setup();
    render(
      <CheckUpsShell list={{ seesAll: false, rows }}>
        <textarea aria-label="draft" />
      </CheckUpsShell>,
    );
    await user.type(screen.getByLabelText("draft"), "half an answer");
    await user.click(stat(/^To answer/));
    expect(stat(/^To answer/)).toHaveAttribute("aria-pressed", "true");
    expect(links()).toEqual(["/check-ups/c1", "/check-ups/c2"]);
    await user.click(stat(/^Evaluated/));
    expect(links()).toEqual(["/check-ups/c4"]);
    await user.click(stat(/^Evaluated/));
    expect(links()).toHaveLength(5);
    expect(screen.getByLabelText("draft")).toHaveValue("half an answer");
  });

  it("offers the Internal Auditor the evaluation queue, with each recipient", async () => {
    const user = userEvent.setup();
    render(<CheckUpsShell list={{ seesAll: true, rows: [...rows, row("c6", { recipient: null })] }}>detail</CheckUpsShell>);
    expect(screen.getByRole("heading", { name: "Check-ups", level: 1 })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^To answer/ })).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: /C6/ })).toHaveTextContent("No Control Owner");
    await user.click(stat(/^Awaiting evaluation/));
    expect(links()).toEqual(["/check-ups/c3"]);
  });

  it("says when the list is empty or nothing matches", async () => {
    const user = userEvent.setup();
    const { unmount } = render(<CheckUpsShell list={{ seesAll: false, rows: [] }}>detail</CheckUpsShell>);
    expect(screen.getByText("No Check-ups are addressed to you.")).toBeInTheDocument();
    unmount();
    render(<CheckUpsShell list={{ seesAll: false, rows: [rows[0]] }}>detail</CheckUpsShell>);
    await user.click(stat(/^Evaluated/));
    expect(screen.getByText("No Check-ups match this filter.")).toBeInTheDocument();
  });

  it("moves focus to the heading of a Check-up picked in the list, not of one opened by its address", async () => {
    const user = userEvent.setup();
    const view = (id: string) => (
      <CheckUpsShell list={{ seesAll: false, rows }}>
        <DetailHeading key={id} id="h">
          Heading {id}
        </DetailHeading>
      </CheckUpsShell>
    );
    const { rerender } = render(view("c1"));
    expect(document.body).toHaveFocus();
    await user.click(screen.getByRole("link", { name: /C2 Control c2/ }));
    segment.value = "c2";
    rerender(view("c2"));
    expect(screen.getByRole("heading", { name: "Heading c2" })).toHaveFocus();
  });

  it("words the due date", () => {
    expect([dueText(0), dueText(1), dueText(-1), dueText(4)]).toEqual(["due today", "due in 1 day", "1 day late", "due in 4 days"]);
  });
});
