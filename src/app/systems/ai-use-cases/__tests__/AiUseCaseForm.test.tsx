import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

const push = vi.hoisted(() => vi.fn());
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: () => {}, push }) }));

import { AiUseCaseForm, parseCategories } from "../AiUseCaseForm";

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
const choices = {
  systems: [
    { id: "s1", name: "Payroll", informationTypes: [{ id: "t1", name: "Salary data" }, { id: "t2", name: "Health data" }] },
    { id: "s2", name: "HR Core", informationTypes: [] },
  ],
  users: [{ id: "u1", name: "Ada" }, { id: "u2", name: "Bo" }],
};

afterEach(() => {
  vi.unstubAllGlobals();
  push.mockClear();
});

describe("parseCategories (#654)", () => {
  it("splits on lines and commas and drops blanks", () => {
    expect(parseCategories("HR queries\n Payroll, ,Health\n")).toEqual(["HR queries", "Payroll", "Health"]);
  });
});

describe("AiUseCaseForm (#654)", () => {
  it("offers the Information Types of the chosen System, posts the record and opens it", async () => {
    const fetchMock = vi.fn().mockResolvedValue(json({ useCase: { id: "uc1" } }, 201));
    vi.stubGlobal("fetch", fetchMock);
    render(<AiUseCaseForm choices={choices} currentUserId="u1" />);
    expect(screen.getByText("Choose a System to see the Information Types it declares.")).toBeInTheDocument();
    await userEvent.type(screen.getByLabelText("Name"), "Leave chatbot");
    await userEvent.selectOptions(screen.getByLabelText("System"), "Payroll");
    await userEvent.click(screen.getByLabelText("Salary data"));
    await userEvent.type(screen.getByLabelText("Intended use"), "Answer leave questions");
    await userEvent.type(screen.getByLabelText("Model reference"), "Model v1");
    await userEvent.type(screen.getByLabelText(/Data categories/), "HR queries{enter}Payroll");
    await userEvent.type(screen.getByLabelText("Human oversight"), "An officer reviews");
    await userEvent.selectOptions(screen.getByLabelText("EU AI Act risk tier"), "High");
    await userEvent.click(screen.getByRole("button", { name: "Create" }));
    await waitFor(() => expect(push).toHaveBeenCalledWith("/systems/ai-use-cases/uc1"));
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("/api/ai-use-cases");
    expect(init.method).toBe("POST");
    expect(JSON.parse(init.body)).toEqual({
      systemId: "s1",
      name: "Leave chatbot",
      ownerId: "u1",
      intendedUse: "Answer leave questions",
      modelReference: "Model v1",
      dataCategories: ["HR queries", "Payroll"],
      informationTypeIds: ["t1"],
      humanOversight: "An officer reviews",
      riskTier: "HIGH",
    });
  });

  it("clears the picked Information Types when the System changes, and says when a System declares none", async () => {
    vi.stubGlobal("fetch", vi.fn());
    render(<AiUseCaseForm choices={choices} currentUserId="u1" defaultSystemId="s1" />);
    await userEvent.click(screen.getByLabelText("Health data"));
    await userEvent.selectOptions(screen.getByLabelText("System"), "HR Core");
    expect(screen.getByText("This System declares no Information Types.")).toBeInTheDocument();
  });

  it("edits with PATCH, keeps the System fixed, keeps a linked type the System no longer declares and leaves the System out of the body", async () => {
    const fetchMock = vi.fn().mockResolvedValue(json({ useCase: { id: "uc1" } }));
    vi.stubGlobal("fetch", fetchMock);
    const useCase = {
      id: "uc1",
      name: "Leave chatbot",
      systemId: "s1",
      ownerId: "u2",
      intendedUse: "Answer",
      modelReference: "M1",
      dataCategories: ["HR"],
      informationTypes: [{ id: "t9", name: "Old data" }],
      humanOversight: "Reviewed",
      riskTier: "LIMITED" as const,
    };
    render(<AiUseCaseForm choices={choices} currentUserId="u1" useCase={useCase} />);
    expect(screen.getByLabelText("System")).toBeDisabled();
    expect(screen.getByLabelText("Old data (no longer declared)")).toBeChecked();
    await userEvent.selectOptions(screen.getByLabelText("EU AI Act risk tier"), "Prohibited");
    await userEvent.click(screen.getByRole("button", { name: "Save changes" }));
    await waitFor(() => expect(push).toHaveBeenCalledWith("/systems/ai-use-cases/uc1"));
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("/api/ai-use-cases/uc1");
    expect(init.method).toBe("PATCH");
    const sent = JSON.parse(init.body);
    expect(sent).toMatchObject({ ownerId: "u2", riskTier: "PROHIBITED", informationTypeIds: ["t9"], dataCategories: ["HR"] });
    expect(sent).not.toHaveProperty("systemId");
  });

  it("shows the server's refusal and stays on the form", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(json({ error: "Only the System's owner, an AI Review Group member or an Admin can add an AI Use Case" }, 403)));
    render(<AiUseCaseForm choices={choices} currentUserId="u1" defaultSystemId="s1" />);
    await userEvent.type(screen.getByLabelText("Name"), "X");
    await userEvent.type(screen.getByLabelText("Intended use"), "Y");
    await userEvent.type(screen.getByLabelText("Model reference"), "Z");
    await userEvent.type(screen.getByLabelText("Human oversight"), "W");
    await userEvent.click(screen.getByRole("button", { name: "Create" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Only the System's owner");
    expect(push).not.toHaveBeenCalled();
  });
});

describe("the reassessment note (#655)", () => {
  it("is shown when editing, not when creating", () => {
    const { unmount } = render(<AiUseCaseForm choices={choices} currentUserId="u1" />);
    expect(screen.queryByText(/back to pending review/)).not.toBeInTheDocument();
    unmount();
    render(
      <AiUseCaseForm
        choices={choices}
        currentUserId="u1"
        useCase={{ id: "uc1", name: "Bot", systemId: "s1", ownerId: "u1", intendedUse: "x", modelReference: "m", dataCategories: [], informationTypes: [], humanOversight: "y", riskTier: "HIGH" }}
      />,
    );
    expect(screen.getByText(/model reference, data categories, Information Types or risk tier/)).toBeInTheDocument();
  });
});
