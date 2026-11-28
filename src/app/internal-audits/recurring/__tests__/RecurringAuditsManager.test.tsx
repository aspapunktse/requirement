import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { RecurringTemplate } from "@/lib/recurring-audits";
import { RecurringAuditsManager, type TemplateControl } from "../RecurringAuditsManager";

const controls: TemplateControl[] = [
  { id: "c1", code: "SEC-001", title: "Access control", category: "Security" },
  { id: "c2", code: "SEC-002", title: "Backups", category: "Security" },
];
const options = { frameworks: [{ id: "f1", name: "Test Framework", version: "1" }], deploymentFacets: [], businessUnits: [] };
const template = (over: Partial<RecurringTemplate> = {}): RecurringTemplate => ({
  id: "t1",
  title: "Test Quarterly access",
  scopeDescription: "",
  frequency: "QUARTERLY",
  dueAfterDays: 30,
  includeOrganization: false,
  active: true,
  filter: {},
  controls: [{ controlId: "c1", code: "SEC-001", title: "Access control", questions: [{ text: "Is access reviewed?", guidance: "Ask for the log" }] }],
  createdBy: { id: "u1", name: "Auditor" },
  openRunCount: 2,
  currentRun: null,
  currentPeriod: "2026 Q4",
  lastRun: { id: "a1", title: "Test Quarterly access · 2026 Q3", status: "LAUNCHED", period: "2026 Q3" },
  ...over,
});
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
type Calls = [string, RequestInit | undefined][];
const calls = () => (fetch as ReturnType<typeof vi.fn>).mock.calls as unknown as Calls;

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("RecurringAuditsManager (#475)", () => {
  it("flags open runs on the row and the editor, and is read-only for other roles", async () => {
    const user = userEvent.setup();
    render(<RecurringAuditsManager initialTemplates={[template()]} controls={controls} options={options} canWrite={false} />);
    const row = screen.getByRole("button", { name: /Test Quarterly access/ });
    expect(row).toHaveTextContent("2 runs open");
    expect(row).toHaveTextContent("Quarterly");
    expect(screen.queryByRole("button", { name: "New Recurring Internal Audit" })).not.toBeInTheDocument();
    await user.click(row);
    expect(screen.getByText(/not closed yet/)).toBeInTheDocument();
    expect(screen.getByLabelText(/^Title/)).toHaveAttribute("readonly");
    expect(screen.queryByRole("button", { name: "Save" })).not.toBeInTheDocument();
  });

  it("creates a template and keeps the guidance of unchanged questions when saving", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(() => Promise.resolve(json({ template: template({ id: "t2", title: "Test New", openRunCount: 0 }) }, 201))),
    );
    const user = userEvent.setup();
    render(<RecurringAuditsManager initialTemplates={[]} controls={controls} options={options} canWrite />);
    await user.click(screen.getByRole("button", { name: "New Recurring Internal Audit" }));
    expect(screen.getByRole("button", { name: "Add Recurring Internal Audit" })).toBeDisabled();
    await user.type(screen.getByLabelText(/^Title/), "Test New");
    await user.selectOptions(screen.getByLabelText("Frequency"), "MONTHLY");
    await user.click(screen.getByRole("checkbox", { name: /SEC-002/ }));
    await user.click(screen.getByRole("button", { name: "Add Recurring Internal Audit" }));
    expect(calls()[0][0]).toBe("/api/recurring-internal-audits");
    expect(calls()[0][1]?.method).toBe("POST");
    const body = JSON.parse(String(calls()[0][1]?.body));
    expect(body).toMatchObject({ title: "Test New", frequency: "MONTHLY", dueAfterDays: 30, active: true, controls: [{ controlId: "c2" }] });
    expect(await screen.findByText(/Added Test New/)).toBeInTheDocument();
  });

  it("shows an error from the server and sends a PATCH with the paused flag", async () => {
    vi.stubGlobal("fetch", vi.fn(() => Promise.resolve(json({ error: "Nope" }, 409))));
    const user = userEvent.setup();
    render(<RecurringAuditsManager initialTemplates={[template()]} controls={controls} options={options} canWrite />);
    await user.click(screen.getByRole("button", { name: /Test Quarterly access/ }));
    await user.click(screen.getByRole("checkbox", { name: /Paused/ }));
    await user.click(screen.getByRole("button", { name: "Save" }));
    expect(calls()[0][0]).toBe("/api/recurring-internal-audits/t1");
    expect(calls()[0][1]?.method).toBe("PATCH");
    const body = JSON.parse(String(calls()[0][1]?.body));
    expect(body.active).toBe(false);
    expect(body.controls[0].questions).toEqual([{ text: "Is access reviewed?", guidance: "Ask for the log" }]);
    expect(await screen.findByRole("alert")).toHaveTextContent("Nope");
  });

  it("deletes after a confirmation", async () => {
    vi.stubGlobal("fetch", vi.fn(() => Promise.resolve(new Response(null, { status: 204 }))));
    const user = userEvent.setup();
    render(<RecurringAuditsManager initialTemplates={[template()]} controls={controls} options={options} canWrite />);
    await user.click(screen.getByRole("button", { name: /Test Quarterly access/ }));
    await user.click(screen.getByRole("button", { name: "Delete template" }));
    expect(calls()).toHaveLength(0);
    await user.click(screen.getByRole("button", { name: "Delete" }));
    expect(calls()[0][1]?.method).toBe("DELETE");
    expect(await screen.findByText(/Deleted Test Quarterly access/)).toBeInTheDocument();
  });

  it("keeps a multiline question and its guidance unchanged when pausing", async () => {
    vi.stubGlobal("fetch", vi.fn(() => Promise.resolve(json({ template: template({ active: false }) }))));
    const multi = "Is access reviewed?\nWho signs it off?";
    const user = userEvent.setup();
    render(
      <RecurringAuditsManager
        initialTemplates={[template({ controls: [{ controlId: "c1", code: "SEC-001", title: "Access control", questions: [{ text: multi, guidance: "Ask for the log" }] }] })]}
        controls={controls}
        options={options}
        canWrite
      />,
    );
    await user.click(screen.getByRole("button", { name: /Test Quarterly access/ }));
    await user.click(screen.getByRole("checkbox", { name: /Paused/ }));
    await user.click(screen.getByRole("button", { name: "Save" }));
    const body = JSON.parse(String(calls()[0][1]?.body));
    expect(body.controls[0].questions).toEqual([{ text: multi, guidance: "Ask for the log" }]);
  });

  it("shows the questions a newly added Control was given once saved", async () => {
    const saved = template({
      controls: [
        { controlId: "c1", code: "SEC-001", title: "Access control", questions: [{ text: "Is access reviewed?", guidance: "Ask for the log" }] },
        { controlId: "c2", code: "SEC-002", title: "Backups", questions: [{ text: "Are backups tested?", guidance: null }] },
      ],
    });
    vi.stubGlobal("fetch", vi.fn(() => Promise.resolve(json({ template: saved }))));
    const user = userEvent.setup();
    render(<RecurringAuditsManager initialTemplates={[template()]} controls={controls} options={options} canWrite />);
    await user.click(screen.getByRole("button", { name: /Test Quarterly access/ }));
    await user.click(screen.getByRole("checkbox", { name: /SEC-002/ }));
    await user.click(screen.getByRole("button", { name: "Save" }));
    const body = JSON.parse(String(calls()[0][1]?.body));
    expect(body.controls[1]).toEqual({ controlId: "c2" });
    expect(await screen.findByDisplayValue("Are backups tested?")).toBeInTheDocument();
  });
});
