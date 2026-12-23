import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

const push = vi.hoisted(() => vi.fn());
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: () => {}, push }) }));

import { AiUseCaseForm, type AiUseCaseFormValues } from "../AiUseCaseForm";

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
    await userEvent.type(screen.getByLabelText("Add a data category"), "HR queries{enter}Payroll");
    await userEvent.type(screen.getByLabelText("Human oversight"), "An officer reviews");
    await userEvent.selectOptions(screen.getByLabelText("EU AI Act risk tier"), "High");
    await userEvent.click(screen.getByRole("button", { name: "Register and send for review" }));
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
      reviewStatus: "APPROVED" as const,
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
    await userEvent.click(screen.getByRole("button", { name: "Register and send for review" }));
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
        useCase={{ id: "uc1", name: "Bot", systemId: "s1", ownerId: "u1", intendedUse: "x", modelReference: "m", dataCategories: [], informationTypes: [], humanOversight: "y", riskTier: "HIGH", reviewStatus: "APPROVED" }}
      />,
    );
    expect(screen.getByText(/model reference, data categories, Information Types or risk tier/)).toBeInTheDocument();
  });
});

describe("data categories and the impact note (#656)", () => {
  const stored: AiUseCaseFormValues = {
    id: "uc1",
    name: "Bot",
    systemId: "s1",
    ownerId: "u1",
    intendedUse: "x",
    modelReference: "m",
    dataCategories: ["Name, address", "Health"],
    informationTypes: [],
    humanOversight: "y",
    riskTier: "HIGH",
    reviewStatus: "APPROVED",
  };
  const save = async (act?: () => Promise<void>, props: { onSaved?: () => void } = {}) => {
    const fetchMock = vi.fn().mockResolvedValue(json({ useCase: { id: "uc1" } }));
    vi.stubGlobal("fetch", fetchMock);
    render(<AiUseCaseForm choices={choices} currentUserId="u1" useCase={stored} {...props} />);
    await act?.();
    await userEvent.click(screen.getByRole("button", { name: "Save changes" }));
    await waitFor(() => expect(fetchMock).toHaveBeenCalled());
    return JSON.parse(fetchMock.mock.calls[0][1].body);
  };

  it("sends a label with a comma unchanged when the form is not touched", async () => {
    expect((await save()).dataCategories).toEqual(["Name, address", "Health"]);
  });

  it("removes, edits and adds single labels, including one typed but not yet added", async () => {
    const sent = await save(async () => {
      await userEvent.click(screen.getByRole("button", { name: "Remove data category Health" }));
      await userEvent.type(screen.getByLabelText("Data category 1"), " and phone");
      await userEvent.type(screen.getByLabelText("Add a data category"), "Pay, bonus");
      await userEvent.click(screen.getByRole("button", { name: "Add" }));
      await userEvent.type(screen.getByLabelText("Add a data category"), "Leave");
    });
    expect(sent.dataCategories).toEqual(["Name, address and phone", "Pay, bonus", "Leave"]);
  });

  it("says what saving would do: nothing yet, only logged, or back to review", async () => {
    vi.stubGlobal("fetch", vi.fn());
    render(<AiUseCaseForm choices={choices} currentUserId="u1" useCase={stored} />);
    expect(screen.getByRole("status")).toHaveTextContent("sends an approved or rejected use case back");
    await userEvent.type(screen.getByLabelText("Name"), " 2");
    expect(screen.getByRole("status")).toHaveTextContent("Only logged, no new review. Changed: name.");
    await userEvent.type(screen.getByLabelText("Model reference"), "2");
    expect(screen.getByRole("status")).toHaveTextContent("Saving puts this use case back to pending review. Changed: model reference.");
  });

  it("stays in place after saving when the caller asks for it", async () => {
    const onSaved = vi.fn();
    await save(undefined, { onSaved });
    await waitFor(() => expect(onSaved).toHaveBeenCalled());
    expect(push).not.toHaveBeenCalled();
  });
});
