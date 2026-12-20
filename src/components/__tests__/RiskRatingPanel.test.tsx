import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { RiskRatingPanel } from "../RiskRatingPanel";
import { ratingRuleError } from "@/lib/risk-rating-rules";

const levels = [1, 2, 3, 4, 5].flatMap((level) => [
  { axis: "LIKELIHOOD", level, label: `L${level}` },
  { axis: "IMPACT", level, label: `I${level}` },
]);
const panel = (ratings: unknown[]) => ({ ratings, rubric: { version: 1, levels }, controlOptions: [{ id: "c1", code: "SEC-1", title: "Patching" }] });
const ok = (body: unknown, status = 200) => Promise.resolve(new Response(JSON.stringify(body), { status }));

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("RiskRatingPanel (#634)", () => {
  it("shows an unrated Risk as a legacy assessment", async () => {
    vi.stubGlobal("fetch", vi.fn(() => ok(panel([]))));
    render(<RiskRatingPanel ratingsUrl="/r" riskTitle="Risk A" canRate={false} />);
    await userEvent.click(screen.getByRole("button", { name: "Rating" }));
    expect(await screen.findByText(/Legacy assessment/)).toBeInTheDocument();
    expect(screen.queryByRole("form", { name: "Rate this Risk" })).toBeNull();
  });

  it("shows only half-done ratings as not rated", async () => {
    const half = { id: "x", inherentLikelihood: 3, inherentImpact: 3, residualLikelihood: null, residualImpact: null, treatment: null, treatmentDecidedOn: null, ratedAt: "2026-12-20T10:00:00.000Z", rubric: { version: 1 }, actor: { name: "Ann" }, controls: [] };
    vi.stubGlobal("fetch", vi.fn(() => ok(panel([half]))));
    render(<RiskRatingPanel ratingsUrl="/r" riskTitle="Risk A" canRate={false} />);
    await userEvent.click(screen.getByRole("button", { name: "Rating" }));
    expect(await screen.findByText(/Not rated: no complete rating yet/)).toBeInTheDocument();
  });

  it("keeps the latest complete rating current when a newer one is half-done", async () => {
    const base = { treatmentDecidedOn: null, rubric: { version: 1 }, actor: { name: "Ann" }, controls: [] };
    const half = { ...base, id: "h", inherentLikelihood: 5, inherentImpact: 5, residualLikelihood: null, residualImpact: null, treatment: null, ratedAt: "2026-12-21T10:00:00.000Z" };
    const full = { ...base, id: "f", inherentLikelihood: 4, inherentImpact: 4, residualLikelihood: 2, residualImpact: 2, treatment: "MITIGATE", ratedAt: "2026-12-20T10:00:00.000Z" };
    vi.stubGlobal("fetch", vi.fn(() => ok(panel([half, full]))));
    render(<RiskRatingPanel ratingsUrl="/r" riskTitle="Risk A" canRate={false} />);
    await userEvent.click(screen.getByRole("button", { name: "Rating" }));
    expect(await screen.findByText(/Inherent 16, residual 4/)).toBeInTheDocument();
    expect(screen.getByText(/a newer rating is in progress/)).toBeInTheDocument();
  });

  it("shows a saved residual even when there is no treatment yet", async () => {
    const noTreatment = { id: "n", inherentLikelihood: 4, inherentImpact: 4, residualLikelihood: 2, residualImpact: 3, treatment: null, treatmentDecidedOn: null, ratedAt: "2026-12-20T10:00:00.000Z", rubric: { version: 1 }, actor: { name: "Ann" }, controls: [] };
    vi.stubGlobal("fetch", vi.fn(() => ok(panel([noTreatment]))));
    render(<RiskRatingPanel ratingsUrl="/r" riskTitle="Risk A" canRate={false} />);
    await userEvent.click(screen.getByRole("button", { name: "Rating" }));
    expect(await screen.findByText(/residual 2×3=6/)).toBeInTheDocument();
    expect(screen.queryByText(/no residual yet/)).toBeNull();
    expect(screen.getByText(/Not rated: no complete rating yet/)).toBeInTheDocument();
  });

  it("marks a Risk above the appetite (#635) and says nothing when it is within", async () => {
    const full = { id: "f", inherentLikelihood: 5, inherentImpact: 5, residualLikelihood: 4, residualImpact: 4, treatment: "ACCEPT", treatmentDecidedOn: null, rubric: { version: 1 }, actor: { name: "Ann" }, controls: [], ratedAt: "2026-12-20T10:00:00.000Z" };
    vi.stubGlobal("fetch", vi.fn(() => ok({ ...panel([full]), appetite: { threshold: 12, breach: { score: 16, threshold: 12 } } })));
    render(<RiskRatingPanel ratingsUrl="/r" riskTitle="Risk A" canRate={false} />);
    await userEvent.click(screen.getByRole("button", { name: "Rating" }));
    expect(await screen.findByText("Above appetite: residual 16, appetite 12")).toBeInTheDocument();
    cleanup();
    vi.stubGlobal("fetch", vi.fn(() => ok({ ...panel([full]), appetite: { threshold: 16, breach: null } })));
    render(<RiskRatingPanel ratingsUrl="/r" riskTitle="Risk A" canRate={false} />);
    await userEvent.click(screen.getByRole("button", { name: "Rating" }));
    await screen.findByText(/Inherent 25, residual 16/);
    expect(screen.queryByText(/Above appetite/)).toBeNull();
  });

  it("shows a load error", async () => {
    vi.stubGlobal("fetch", vi.fn(() => ok({}, 500)));
    render(<RiskRatingPanel ratingsUrl="/r" riskTitle="Risk A" canRate />);
    await userEvent.click(screen.getByRole("button", { name: "Rating" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Failed to load the rating");
  });

  it("posts a rating and shows the server's refusal", async () => {
    const fetchMock = vi.fn((_url: string, init?: RequestInit) => (init?.method === "POST" ? ok({ error: "A mitigating Control must apply to the Risk's System" }, 400) : ok(panel([]))));
    vi.stubGlobal("fetch", fetchMock);
    render(<RiskRatingPanel ratingsUrl="/r" riskTitle="Risk A" canRate />);
    await userEvent.click(screen.getByRole("button", { name: "Rating" }));
    await userEvent.selectOptions(await screen.findByLabelText("Residual impact"), "2");
    await userEvent.click(screen.getByLabelText(/SEC-1/));
    await userEvent.click(screen.getByRole("button", { name: "Save rating" }));
    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent("must apply to the Risk's System"));
    const post = fetchMock.mock.calls.find(([, init]) => init?.method === "POST")!;
    expect(JSON.parse(post[1]!.body as string)).toMatchObject({ inherentLikelihood: 3, residualImpact: 2, treatment: "MITIGATE", controlIds: ["c1"] });
  });
});

describe("ratingRuleError", () => {
  const base = { inherentLikelihood: 4, inherentImpact: 4, controlIds: [] as string[] };
  it("accepts an inherent-only rating", () => expect(ratingRuleError(base)).toBeNull());
  it("needs a Control to go below the inherent", () => {
    expect(ratingRuleError({ ...base, residualLikelihood: 3, residualImpact: 4 })).toMatch(/needs at least one mitigating Control/);
    expect(ratingRuleError({ ...base, residualLikelihood: 3, residualImpact: 4, controlIds: ["c"] })).toBeNull();
  });
  it("refuses a residual above the inherent, and a lone treatment", () => {
    expect(ratingRuleError({ ...base, residualLikelihood: 5, residualImpact: 4, controlIds: ["c"] })).toMatch(/can't be above/);
    expect(ratingRuleError({ ...base, treatment: "ACCEPT" })).toMatch(/treatment decision and its date/);
  });
});
