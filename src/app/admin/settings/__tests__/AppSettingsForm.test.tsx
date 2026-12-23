import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AppSettingsForm } from "../AppSettingsForm";
import type { AppSettingDefinition, AppSettingValue } from "@/lib/app-settings";

const definitions: AppSettingDefinition[] = [
  { key: "systems.staleDraftDays", section: "Systems list", label: "Stale Draft after", help: "Help one.", unit: "days", type: "integer", min: 1, max: 365, default: 60, affectsTrends: true },
  { key: "systems.underFulfilledPercent", section: "Systems list", label: "Under N% met threshold", help: "Help two.", unit: "%", type: "integer", min: 1, max: 100, default: 70, affectsTrends: true },
];
const values: AppSettingValue[] = [
  { key: "systems.staleDraftDays", value: 60, isDefault: true, updatedAt: null, updatedByName: null },
  { key: "systems.underFulfilledPercent", value: 80, isDefault: false, updatedAt: "2026-10-25T10:30:00.000Z", updatedByName: "Test Admin" },
];

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
const renderForm = () => render(<AppSettingsForm sections={["Systems list"]} definitions={definitions} values={values} />);

afterEach(() => vi.unstubAllGlobals());

describe("AppSettingsForm text setting (#273)", () => {
  const textDefinition: AppSettingDefinition = { key: "organization.name", section: "Organization", label: "Organization name", help: "Help three.", type: "text", maxLength: 10, default: "" };

  it("renders a text input, saves the trimmed text and refuses one that is too long", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      json({ changed: true, setting: { key: "organization.name", value: "Acme AB", isDefault: false, updatedAt: "2026-10-26T08:00:00.000Z", updatedByName: "Test Admin" } }),
    );
    vi.stubGlobal("fetch", fetchMock);
    render(
      <AppSettingsForm
        sections={["Organization"]}
        definitions={[textDefinition]}
        values={[{ key: "organization.name", value: "", isDefault: true, updatedAt: null, updatedByName: null }]}
      />,
    );
    const input = screen.getByLabelText("Organization name");
    expect(input).toHaveAttribute("type", "text");
    expect(screen.getByRole("button", { name: "Save" })).toBeDisabled();
    await userEvent.type(input, "Way too long name");
    expect(screen.getByRole("alert")).toHaveTextContent("At most 10 characters");
    expect(screen.getByRole("button", { name: "Save" })).toBeDisabled();
    await userEvent.clear(input);
    await userEvent.type(input, "  Acme AB ");
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(screen.getByText("Saved")).toBeInTheDocument());
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({ key: "organization.name", value: "Acme AB" });
    expect(input).toHaveValue("Acme AB");
  });
});

describe("AppSettingsForm (#240)", () => {
  it("shows each setting with its value, default, and who last changed it, and says trend lines can jump", () => {
    renderForm();
    expect(screen.getByRole("heading", { name: "Systems list" })).toBeInTheDocument();
    expect(screen.getByLabelText("Stale Draft after")).toHaveValue("60");
    expect(screen.getByLabelText("Under N% met threshold")).toHaveValue("80");
    expect(screen.getByText(/Default 60 days\. Not changed yet/)).toBeInTheDocument();
    expect(screen.getByText(/Default 70 %\. Last changed by Test Admin on /)).toBeInTheDocument();
    expect(screen.getByText(/trend lines on the Systems list count earlier days under the value that was in force then/)).toBeInTheDocument();
  });

  it("keeps Save off until the value is a changed whole number in range, and says why", async () => {
    renderForm();
    const [save] = screen.getAllByRole("button", { name: "Save" });
    const input = screen.getByLabelText("Stale Draft after");
    expect(save).toBeDisabled(); // unchanged
    await userEvent.clear(input);
    await userEvent.type(input, "0");
    expect(save).toBeDisabled();
    expect(screen.getByRole("alert")).toHaveTextContent("A whole number from 1 to 365");
    await userEvent.clear(input);
    await userEvent.type(input, "366");
    expect(save).toBeDisabled();
    await userEvent.clear(input);
    await userEvent.type(input, "4.5");
    expect(save).toBeDisabled();
    await userEvent.clear(input);
    await userEvent.type(input, "45");
    expect(save).toBeEnabled();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("PATCHes the key and the number, then shows the saved value and who changed it", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      json({ changed: true, setting: { key: "systems.staleDraftDays", value: 45, isDefault: false, updatedAt: "2026-10-26T08:00:00.000Z", updatedByName: "Test Admin" } }),
    );
    vi.stubGlobal("fetch", fetchMock);
    renderForm();
    const input = screen.getByLabelText("Stale Draft after");
    await userEvent.clear(input);
    await userEvent.type(input, "45");
    await userEvent.click(screen.getAllByRole("button", { name: "Save" })[0]);

    await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent("Saved"));
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("/api/settings");
    expect(init.method).toBe("PATCH");
    expect(JSON.parse(init.body)).toEqual({ key: "systems.staleDraftDays", value: 45 });
    expect(screen.getByText(/Default 60 days\. Last changed by Test Admin/)).toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: "Save" })[0]).toBeDisabled();
  });

  it("shows the server's refusal and keeps the typed value", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(json({ error: "Only Admins" }, 403)));
    renderForm();
    const input = screen.getByLabelText("Stale Draft after");
    await userEvent.clear(input);
    await userEvent.type(input, "45");
    await userEvent.click(screen.getAllByRole("button", { name: "Save" })[0]);
    expect(await screen.findByRole("alert")).toHaveTextContent("Only Admins");
    expect(input).toHaveValue("45");
  });
});

describe("AppSettingsForm boolean setting (#328)", () => {
  const def: AppSettingDefinition = { key: "evaluation.stagedForNewSystems", section: "Evaluation", label: "Staged evaluation for new Systems", help: "Help four.", type: "boolean", default: false };

  it("renders a checkbox, saves true when it is ticked and says the default is off", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      json({ changed: true, setting: { key: def.key, value: true, isDefault: false, updatedAt: "2026-11-09T08:00:00.000Z", updatedByName: "Test Admin" } }),
    );
    vi.stubGlobal("fetch", fetchMock);
    render(
      <AppSettingsForm sections={["Evaluation"]} definitions={[def]} values={[{ key: def.key, value: false, isDefault: true, updatedAt: null, updatedByName: null }]} />,
    );
    const box = screen.getByRole("checkbox");
    expect(box).not.toBeChecked();
    expect(screen.getByText(/Default off\./)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Save" })).toBeDisabled();
    await userEvent.click(box);
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(screen.getByText("Saved")).toBeInTheDocument());
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({ key: def.key, value: true });
    expect(box).toBeChecked();
  });
});

describe("AppSettingsForm Review Group setting (#646)", () => {
  const groupDefinition: AppSettingDefinition = { key: "privacy.reviewGroup", section: "Privacy", label: "Privacy Review Group", help: "Help four.", type: "reviewGroup", default: "" };

  it("offers the groups and Not set, saves the chosen group's id and says none is set by default", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      json({ changed: true, setting: { key: "privacy.reviewGroup", value: "g2", isDefault: false, updatedAt: "2026-12-20T08:00:00.000Z", updatedByName: "Test Admin" } }),
    );
    vi.stubGlobal("fetch", fetchMock);
    render(
      <AppSettingsForm
        sections={["Privacy"]}
        definitions={[groupDefinition]}
        values={[{ key: "privacy.reviewGroup", value: "", isDefault: true, updatedAt: null, updatedByName: null }]}
        reviewGroups={[{ id: "g1", name: "Alpha group" }, { id: "g2", name: "Privacy group" }]}
      />,
    );
    const select = screen.getByLabelText("Privacy Review Group");
    expect(select).toHaveValue("");
    expect(screen.getByText(/no one can decide/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Save" })).toBeDisabled();
    await userEvent.selectOptions(select, "g2");
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(screen.getByText("Saved")).toBeInTheDocument());
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({ key: "privacy.reviewGroup", value: "g2" });
  });
});

describe("AppSettingsForm in the register (#506)", () => {
  const facts = { now: "2026-12-11T00:00:00.000Z", systems: [], openRisks: 0, residualScores: [], reviewGroups: [], processingActivities: 0, aiUseCases: 0 };

  it("shows the effect of the typed value, and Use default fills the draft without saving", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    render(<AppSettingsForm sections={["Systems list"]} definitions={definitions} values={values} facts={facts} />);
    expect(screen.getByText(/would be under 80% met/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Use default for Under N% met threshold" }));
    expect(screen.getByLabelText("Under N% met threshold")).toHaveValue("70");
    expect(screen.getByText(/would be under 70% met\. Now 0 at 80%/)).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("hides a row the register filters out without losing its draft", async () => {
    const { rerender } = render(<AppSettingsForm sections={["Systems list"]} definitions={definitions} values={values} />);
    await userEvent.clear(screen.getByLabelText("Stale Draft after"));
    await userEvent.type(screen.getByLabelText("Stale Draft after"), "45");
    rerender(<AppSettingsForm sections={["Systems list"]} definitions={definitions} values={values} isShown={() => false} />);
    expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
    rerender(<AppSettingsForm sections={["Systems list"]} definitions={definitions} values={values} />);
    expect(screen.getByLabelText("Stale Draft after")).toHaveValue("45");
  });
});
