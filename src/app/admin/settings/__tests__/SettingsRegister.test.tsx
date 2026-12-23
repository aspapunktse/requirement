import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { APP_SETTINGS, SETTING_SECTIONS } from "@/lib/app-settings";
import { DEFAULT_SENSITIVITY_LEVELS } from "@/lib/sensitivity-level-defaults";
import { SettingsRegister } from "../SettingsRegister";

const values = APP_SETTINGS.map((setting) => ({
  key: setting.key,
  value: setting.key === "systems.staleDraftDays" ? 30 : setting.default,
  isDefault: setting.key !== "systems.staleDraftDays",
  updatedAt: null,
  updatedByName: null,
}));
const facts = { now: "2026-12-11T00:00:00.000Z", systems: [], openRisks: 0, residualScores: [], reviewGroups: [], processingActivities: 0, aiUseCases: 0 };
const usage = Object.fromEntries(DEFAULT_SENSITIVITY_LEVELS.map(({ level }) => [level, { systems: level, controls: 0, informationTypes: 1 }]));

afterEach(cleanup);
afterEach(() => vi.unstubAllGlobals());

const renderRegister = () => render(<SettingsRegister sections={SETTING_SECTIONS} definitions={APP_SETTINGS} values={values} levels={[...DEFAULT_SENSITIVITY_LEVELS]} levelUsage={usage} facts={facts} />);

describe("SettingsRegister", () => {
  it("filters on changed, default and Sensitivity Levels, and searches", async () => {
    renderRegister();
    expect(screen.getByRole("img", { name: `1 of ${APP_SETTINGS.length} App Settings changed from their default` })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Sensitivity Levels" })).toBeInTheDocument();

    const changed = screen.getByRole("button", { name: /Changed from default/ });
    await userEvent.click(changed);
    expect(changed).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("textbox", { name: "Stale Draft after" })).toBeInTheDocument();
    expect(screen.queryByRole("textbox", { name: "Risk appetite" })).not.toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Sensitivity Levels" })).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: /^Sensitivity Levels/ }));
    expect(screen.queryByRole("textbox", { name: "Stale Draft after" })).not.toBeInTheDocument();
    expect(screen.getByRole("textbox", { name: "Label for level 1" })).toBeInTheDocument();
    expect(screen.getByText("1 System, 1 Information Type, 0 Controls with this minimum")).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: /All settings/ }));
    await userEvent.type(screen.getByRole("searchbox", { name: "Search settings" }), "appetite");
    expect(screen.getByRole("textbox", { name: "Risk appetite" })).toBeInTheDocument();
    expect(screen.queryByRole("textbox", { name: "Stale Draft after" })).not.toBeInTheDocument();
    await userEvent.type(screen.getByRole("searchbox", { name: "Search settings" }), "zzz");
    expect(screen.getByText("No setting matches.")).toBeVisible();
  });
});
