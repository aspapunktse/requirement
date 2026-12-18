import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { OnboardingInterview } from "@/app/systems/new/OnboardingInterview";
import type { OnboardingCatalog, OnboardingControl } from "@/lib/onboarding-interview";

const push = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push }),
}));

const control = (code: string, patch: Partial<OnboardingControl> = {}): OnboardingControl => ({
  id: `id-${code}`,
  code,
  title: `Title of ${code}`,
  applicability: "PER_SYSTEM",
  deploymentFacetIds: [],
  minSensitivityLevel: null,
  minIntegrityImpactLevel: null,
  minAvailabilityImpactLevel: null,
  frameworkIds: ["base"],
  organizationFulfilled: false,
  offerings: [],
  ...patch,
});

const catalog: OnboardingCatalog = {
  sensitivityLevels: [
    { level: 1, label: "Public", description: "Information anyone may see." },
    { level: 2, label: "Internal", description: "Everyday business information." },
    { level: 3, label: "Sensitive", description: "Would cause harm if it leaked." },
    { level: 4, label: "Highly Sensitive", description: "Would seriously harm people." },
    { level: 5, label: "Critical Sensitivity", description: "Would threaten the organisation." },
  ],
  informationTypes: [
    { id: "it-code", name: "Source code", description: "Our own software", sensitivityLevel: 3, suggestedFrameworkIds: [] },
    { id: "it-pay", name: "Payroll", description: "Salaries and bank details", sensitivityLevel: 4, suggestedFrameworkIds: [] },
  ],
  deploymentFacets: [
    { id: "f-saas", name: "Software as a service", description: "We subscribe to it and log in", requiresVendorDetails: false },
    { id: "f-prem", name: "On-premises", description: "We run it in our own data centre", requiresVendorDetails: false },
    { id: "f-vendor", name: "Bought as a service", description: "A vendor runs it for us", requiresVendorDetails: true },
  ],
  frameworks: [
    { id: "base", name: "ISO/IEC 27001", version: "2022", description: null, isBase: true, onboardingQuestion: null, onboardingHint: null },
    { id: "gdpr", name: "GDPR", version: "2016", description: null, isBase: false, onboardingQuestion: "Does it hold personal data about people?", onboardingHint: "Customers, employees, patients." },
    { id: "ccm", name: "CSA CCM", version: "4", description: "Cloud controls matrix", isBase: false, onboardingQuestion: null, onboardingHint: null },
  ],
  providers: [
    { id: "p1", name: "Landing Zone", onboarded: true },
    { id: "p2", name: "Backup Service", onboarded: false },
  ],
  controls: [
    control("C-1"),
    control("C-2", { deploymentFacetIds: ["f-prem"] }),
    control("C-3", { frameworkIds: ["gdpr"] }),
    control("C-4", { minSensitivityLevel: 4 }),
    control("C-5", { offerings: [{ providerId: "p1", type: "FULL", customerResponsibility: null, fulfilled: true }] }),
    control("C-6", { offerings: [{ providerId: "p1", type: "SHARED", customerResponsibility: "Review the access list", fulfilled: false }] }),
    control("C-7", { frameworkIds: ["ccm"] }),
  ],
};

function mockFetch(overrides: { onPost?: () => Response; catalogResponse?: () => Response } = {}) {
  return vi.fn((input: string | URL | Request, init?: RequestInit) => {
    const url = typeof input === "string" ? input : input.toString();
    const method = init?.method ?? "GET";
    if (url.endsWith("/api/system-onboarding") && method === "GET") {
      return Promise.resolve(overrides.catalogResponse?.() ?? new Response(JSON.stringify(catalog), { status: 200 }));
    }
    if (url.endsWith("/api/systems") && method === "POST") {
      return Promise.resolve(overrides.onPost?.() ?? new Response(JSON.stringify({ system: { id: "sys1" } }), { status: 201 }));
    }
    if (url.endsWith("/api/systems/bso-candidates") && method === "GET") {
      return Promise.resolve(
        new Response(
          JSON.stringify({
            users: [
              { id: "u-me", name: "Me Myself", email: "me@example.com", role: "SYSTEM_OWNER" },
              { id: "u-bso", name: "Bea Business", email: "bea@example.com", role: "VIEWER" },
            ],
          }),
          { status: 200 },
        ),
      );
    }
    if (url.startsWith("/api/vendors") && (init?.method ?? "GET") === "GET") return Promise.resolve(new Response(JSON.stringify({ vendors: [{ id: "v-acme", name: "Acme Cloud", websiteUrl: null, trustUrl: null, retired: false, systemCount: 0 }] }), { status: 200 }));
    throw new Error(`Unexpected fetch: ${method} ${url}`);
  });
}

const postedBody = () => {
  const call = (fetch as ReturnType<typeof vi.fn>).mock.calls.find(([, init]) => init?.method === "POST");
  return call ? JSON.parse(call[1].body) : null;
};

/** The question card's title (the live list has its own level-2 heading). */
const questionTitle = () => document.getElementById("ob-q-title")!;

/** The long walkthroughs click through ~10 controls; each click re-renders the whole interview, which takes ~3-4 s on a loaded CI runner, so they get more than the default 5 s. */
const LONG_WALKTHROUGH = 15000;

/** Opens the interview on its first step, "About the system". */
async function setupAtAbout(userId?: string) {
  const user = userEvent.setup();
  render(<OnboardingInterview userId={userId} />);
  await screen.findByRole("heading", { name: "What is the system?" });
  return user;
}

/** Opens the interview and moves past "About the system" to the Delivery step. */
async function setup(userId?: string) {
  const user = await setupAtAbout(userId);
  await user.click(screen.getByRole("button", { name: "Next" }));
  await screen.findByRole("heading", { name: "How do you get the system?" });
  return user;
}

/** Fill a text field in one paste event (still through the change handler), not one keystroke at a time: typing re-renders the whole interview per key and made the long cases slow enough to hit the default timeout. */
async function fill(user: ReturnType<typeof userEvent.setup>, field: HTMLElement, text: string) {
  await user.click(field);
  await user.paste(text);
}

/** Names the System on the About step, then returns to the step the test was on. */
async function nameIt(user: ReturnType<typeof userEvent.setup>, text: string, backTo = "Delivery") {
  await user.click(screen.getByRole("button", { name: "About the system" }));
  await fill(user, screen.getByLabelText("System name"), text);
  await user.click(screen.getByRole("button", { name: backTo }));
}

const next = (user: ReturnType<typeof userEvent.setup>) => user.click(screen.getByRole("button", { name: "Next" }));

describe("OnboardingInterview", () => {
  beforeEach(() => {
    push.mockClear();
    vi.stubGlobal("fetch", mockFetch());
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("shows the hero, the eight steps, the first question and the live list", async () => {
    await setup();

    expect(screen.getByRole("heading", { level: 1, name: "Onboard a new System" })).toBeInTheDocument();
    expect(screen.getByRole("navigation", { name: "Breadcrumb" })).toHaveTextContent("Systems / New System");
    const steps = within(screen.getByRole("list", { name: "Steps" })).getAllByRole("button");
    expect(steps.map((b) => b.textContent)).toEqual(["1About the system", "2Delivery", "3Sensitivity", "4Integrity", "5Downtime", "6Laws and standards", "7Relies on", "8Review"]);
    expect(screen.getByText("Step 2 of 8")).toBeInTheDocument();
    expect(screen.getByText("Pick every option that fits. A system that is partly bought as a service and partly run by you takes both.")).toBeInTheDocument();
    expect(screen.getByRole("checkbox", { name: "Software as a service" })).toHaveAccessibleDescription(/We subscribe to it and log in/);
    // Before any answer: the Controls with no scoping apply, of all seven in the library.
    expect(screen.getByRole("heading", { name: /3 Controls apply, of 7 in the library/ })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: /You do this . 3/ })).toBeInTheDocument();
  });

  it("keeps Next disabled until a Deployment Facet is picked, and the later steps with it", async () => {
    const user = await setup();

    expect(screen.getByRole("button", { name: "Next" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Sensitivity" })).toBeDisabled();
    await user.click(screen.getByRole("checkbox", { name: "Software as a service" }));
    expect(screen.getByRole("button", { name: "Next" })).toBeEnabled();
    await user.click(screen.getByRole("checkbox", { name: "Software as a service" }));
    expect(screen.getByRole("button", { name: "Next" })).toBeDisabled();
  });

  it("shows each Sensitivity Level as its chip with its description", async () => {
    const user = await setup();
    await user.click(screen.getByRole("checkbox", { name: "Software as a service" }));
    await next(user);
    const radios = screen.getAllByRole("radio");
    expect(radios).toHaveLength(5);
    const critical = screen.getByRole("radio", { name: "Sensitivity Level: Critical Sensitivity" });
    expect(critical).toHaveAccessibleDescription(/Would threaten the organisation\./);
    expect(screen.getByRole("img", { name: "Sensitivity Level: Public" })).toHaveStyle({ color: "var(--rg-sensitivity-1-fg)" });
  });

  it("steps forward and back, and jumps through the stepper", async () => {
    const user = await setup();
    await user.click(screen.getByRole("checkbox", { name: "Software as a service" }));

    await next(user);
    expect(questionTitle()).toHaveTextContent("What is the most sensitive information in it?");
    expect(screen.getByText("Step 3 of 8")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Sensitivity" })).toHaveAttribute("aria-current", "step");
    await next(user);
    expect(questionTitle()).toHaveTextContent("What happens if its data is wrong or tampered with?");

    await user.click(screen.getByRole("button", { name: "Back" }));
    expect(questionTitle()).toHaveTextContent("What is the most sensitive information in it?");

    await user.click(screen.getByRole("button", { name: "Relies on" }));
    expect(questionTitle()).toHaveTextContent("What company services does it rely on?");
    await user.click(screen.getByRole("button", { name: "Delivery" }));
    expect(questionTitle()).toHaveTextContent("How do you get the system?");
    // The answer is still there.
    expect(screen.getByRole("checkbox", { name: "Software as a service" })).toBeChecked();
  });

  it("shows what each answer would do to the list, and updates the list, counts and the change note on every answer", async () => {
    const user = await setup();

    // Picking On-premises would add C-2; Software as a service changes nothing.
    expect(screen.getByRole("checkbox", { name: "On-premises" })).toHaveAccessibleDescription(/\+1/);
    expect(screen.getByRole("checkbox", { name: "Software as a service" })).toHaveAccessibleDescription(/No change/);

    await user.click(screen.getByRole("checkbox", { name: "On-premises" }));
    expect(screen.getByRole("heading", { name: /4 Controls apply, of 7 in the library/ })).toBeInTheDocument();
    expect(screen.getByText("C-2")).toBeInTheDocument();
    const note = document.querySelector(".ob-note")!;
    expect(note).toHaveAttribute("aria-live", "polite");
    expect(note).toHaveTextContent("+1 now apply");
    // Unticking it again would remove it.
    expect(screen.getByRole("checkbox", { name: "On-premises" })).toHaveAccessibleDescription(/−1/);
    await user.click(screen.getByRole("checkbox", { name: "On-premises" }));
    expect(screen.queryByText("C-2")).not.toBeInTheDocument();
    expect(document.querySelector(".ob-note")).toHaveTextContent("−1 no longer apply");

    await user.click(screen.getByRole("checkbox", { name: "Software as a service" }));
    await next(user);
    // Sensitivity: Highly Sensitive adds C-4. The radio that is selected says so.
    expect(screen.getByRole("radio", { name: "Sensitivity Level: Highly Sensitive" })).toHaveAccessibleDescription(/\+1/);
    expect(screen.getByRole("radio", { name: "Sensitivity Level: Internal" })).toHaveAccessibleDescription(/No change/);
    await user.click(screen.getByRole("radio", { name: "Sensitivity Level: Highly Sensitive" }));
    expect(screen.getByRole("radio", { name: "Sensitivity Level: Highly Sensitive" })).toHaveAccessibleDescription(/Selected/);
    expect(screen.getByRole("radio", { name: "Sensitivity Level: Internal" })).toHaveAccessibleDescription(/−1/);
    expect(screen.getByRole("heading", { name: /4 Controls apply/ })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Clear my answer" }));
    expect(screen.getByRole("heading", { name: /3 Controls apply/ })).toBeInTheDocument();
  });

  it("asks the Framework questions as Yes/No, lists the other Frameworks as cards and shows the base as always included", async () => {
    const user = await setup();
    await user.click(screen.getByRole("checkbox", { name: "Software as a service" }));
    await user.click(screen.getByRole("button", { name: "Laws and standards" }));

    expect(screen.getByText("Does it hold personal data about people?")).toBeInTheDocument();
    expect(screen.getByText("Customers, employees, patients.")).toBeInTheDocument();
    expect(screen.getByText("Always included")).toBeInTheDocument();
    expect(screen.getByText(/ISO\/IEC 27001 2022 is the base Framework/)).toBeInTheDocument();

    const yes = screen.getByRole("radio", { name: "Yes" });
    expect(yes).toHaveAccessibleDescription(/\+1/);
    await user.click(yes);
    expect(screen.getByText("C-3")).toBeInTheDocument();
    await user.click(screen.getByRole("radio", { name: "No" }));
    expect(screen.queryByText("C-3")).not.toBeInTheDocument();

    await user.click(screen.getByRole("checkbox", { name: "CSA CCM 4" }));
    expect(screen.getByText("C-7")).toBeInTheDocument();
  });

  it("changes the groups when a Provider is picked, and says a Provider that is not Onboarded counts once it is", async () => {
    const user = await setup();
    await user.click(screen.getByRole("checkbox", { name: "Software as a service" }));
    await user.click(screen.getByRole("button", { name: "Relies on" }));

    expect(screen.getByRole("checkbox", { name: "Landing Zone" })).toHaveAccessibleDescription(/Offers 2 of the 3 applicable Controls/);
    expect(screen.getByRole("checkbox", { name: "Landing Zone" })).toHaveAccessibleDescription(/2 change owner/);
    expect(screen.getByRole("checkbox", { name: "Backup Service" })).toHaveAccessibleDescription(/Its Offerings count once it is/);
    expect(screen.getByRole("heading", { name: /Covered for you . 0/ })).toBeInTheDocument();

    await user.click(screen.getByRole("checkbox", { name: "Landing Zone" }));
    expect(screen.getByRole("heading", { name: /You do this . 1/ })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: /Shared . 1/ })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: /Covered for you . 1/ })).toBeInTheDocument();
    expect(screen.getByRole("region", { name: "Shared" })).toHaveTextContent("Shared with Landing Zone. Your part: Review the access list");
    expect(screen.getByRole("region", { name: "Covered for you" })).toHaveTextContent("Covered by Landing Zone");
    expect(screen.getByText("Title of C-5").closest("section")).toHaveAttribute("aria-label", "Covered for you");
    // The total does not change: Providers change who does the work.
    expect(screen.getByRole("heading", { name: /3 Controls apply, of 7/ })).toBeInTheDocument();
  });

  it("summarises the answers on the last step, with Edit links back", async () => {
    const user = await setup();
    await nameIt(user, "  Payroll  ");
    await user.click(screen.getByRole("checkbox", { name: "On-premises" }));
    await user.click(screen.getByRole("button", { name: "Sensitivity" }));
    await user.click(screen.getByRole("radio", { name: "Sensitivity Level: Highly Sensitive" }));
    await user.click(screen.getByRole("button", { name: "Laws and standards" }));
    await user.click(screen.getByRole("radio", { name: "Yes" }));
    await user.click(screen.getByRole("button", { name: "Relies on" }));
    await user.click(screen.getByRole("checkbox", { name: "Landing Zone" }));
    await next(user);

    expect(questionTitle()).toHaveTextContent("Review and create");
    expect(screen.getByText("Step 8 of 8")).toBeInTheDocument();
    const rows = screen.getByText("Your answers").closest(".ob-sum") as HTMLElement;
    expect(within(rows).getByText("Delivery").nextElementSibling).toHaveTextContent("On-premises");
    expect(within(rows).getByText("Sensitivity").nextElementSibling).toHaveTextContent("Highly Sensitive");
    expect(within(rows).getByText("Integrity").nextElementSibling).toHaveTextContent("Not answered");
    expect(within(rows).getByText("Downtime").nextElementSibling).toHaveTextContent("Not answered");
    expect(within(rows).getByText("Laws and standards").nextElementSibling).toHaveTextContent("GDPR 2016");
    expect(within(rows).getByText("Relies on").nextElementSibling).toHaveTextContent("Landing Zone");
    expect(within(rows.querySelector(".hc-card-h") as HTMLElement).getByRole("img", { name: "Sensitivity Level: Highly Sensitive" })).toBeInTheDocument();
    expect(screen.getByRole("img", { name: "Integrity not classified, Availability not classified" })).toBeInTheDocument();
    expect(screen.getByText(/Controls apply\./)).toHaveTextContent("6 Controls apply. 4 need work from you; the rest are shared or already covered.");
    expect(screen.getByText(/Your answers can change later/)).toBeInTheDocument();

    // Edit goes back to the step, and the answer is kept.
    await user.click(screen.getByRole("button", { name: "Edit Sensitivity" }));
    expect(questionTitle()).toHaveTextContent("What is the most sensitive information in it?");
    expect(screen.getByRole("radio", { name: "Sensitivity Level: Highly Sensitive" })).toBeChecked();
    await user.click(screen.getByRole("button", { name: "Review" }));
    expect(questionTitle()).toHaveTextContent("Review and create");
  }, LONG_WALKTHROUGH);

  it("creates the System with one request carrying every answer", async () => {
    const user = await setup();
    await nameIt(user, "  Payroll  ");
    await user.click(screen.getByRole("checkbox", { name: "On-premises" }));
    await user.click(screen.getByRole("button", { name: "Sensitivity" }));
    await user.click(screen.getByRole("radio", { name: "Sensitivity Level: Highly Sensitive" }));
    await user.click(screen.getByRole("button", { name: "Laws and standards" }));
    await user.click(screen.getByRole("radio", { name: "Yes" }));
    await user.click(screen.getByRole("button", { name: "Relies on" }));
    await user.click(screen.getByRole("checkbox", { name: "Landing Zone" }));
    await user.click(screen.getByRole("button", { name: "Review" }));

    await user.click(screen.getByRole("button", { name: "About the system" }));
    await user.selectOptions(screen.getByLabelText("Vendor (optional)"), "Acme Cloud");
    await fill(user, screen.getByLabelText("Description (optional)"), "Pays people");
    await user.click(screen.getByRole("button", { name: "Review" }));
    await user.click(screen.getByRole("button", { name: "Create System" }));

    await waitFor(() => expect(push).toHaveBeenCalledWith("/systems/sys1"));
    expect(postedBody()).toEqual({
      name: "Payroll",
      vendorId: "v-acme",
      description: "Pays people",
      sensitivityLevel: 4,
      deploymentFacetIds: ["f-prem"],
      frameworkScopeIds: ["gdpr"],
      providerIds: ["p1"],
    });
  }, LONG_WALKTHROUGH);

  it("lets the creator pick an optional Business System Owner on the review step, never themself, and sends the pick", async () => {
    const user = await setup("u-me");
    await nameIt(user, "Payroll");
    await user.click(screen.getByRole("checkbox", { name: "On-premises" }));
    await user.click(screen.getByRole("button", { name: "Review" }));

    const picker = await screen.findByRole("combobox", { name: "Business System Owner (optional)" });
    await waitFor(() => expect(picker).toBeEnabled());
    expect(within(picker).getAllByRole("option").map((option) => option.textContent)).toEqual(["Not set", "Bea Business (bea@example.com)"]);
    await user.selectOptions(picker, "u-bso");
    await user.click(screen.getByRole("button", { name: "Create System" }));

    await waitFor(() => expect(push).toHaveBeenCalledWith("/systems/sys1"));
    expect(postedBody()).toMatchObject({ name: "Payroll", businessSystemOwnerId: "u-bso" });
  }, LONG_WALKTHROUGH);

  it("needs a name before it creates, and shows the server's refusal", async () => {
    vi.stubGlobal("fetch", mockFetch({ onPost: () => new Response(JSON.stringify({ error: "Only a System Owner, Risk Owner or Admin can create a System" }), { status: 403 }) }));
    const user = await setup();
    await user.click(screen.getByRole("checkbox", { name: "Software as a service" }));
    await user.click(screen.getByRole("button", { name: "Review" }));

    expect(screen.getByRole("button", { name: "Create System" })).toBeDisabled();
    expect(screen.getByText(/Name the System \(step 1\) before creating it/)).toBeInTheDocument();
    await nameIt(user, "Payroll", "Review");
    await user.click(screen.getByRole("button", { name: "Create System" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("Only a System Owner, Risk Owner or Admin can create a System");
    expect(push).not.toHaveBeenCalled();
    // Only the name and a Facet are sent when nothing else was answered.
    expect(postedBody()).toMatchObject({ name: "Payroll", deploymentFacetIds: ["f-saas"], frameworkScopeIds: [], providerIds: [] });
    expect(postedBody()).not.toHaveProperty("sensitivityLevel");
    expect(screen.getByRole("button", { name: "Create System" })).toBeEnabled();
  });

  it("lets a Control that leaves the list animate out, hidden and inert and not counted, then removes it", async () => {
    vi.stubGlobal("matchMedia", (query: string) => ({ matches: false, media: query, addEventListener: vi.fn(), removeEventListener: vi.fn() }));
    const user = await setup();
    await user.click(screen.getByRole("checkbox", { name: "On-premises" }));
    expect(screen.getByText("C-2")).toBeInTheDocument();

    await user.click(screen.getByRole("checkbox", { name: "On-premises" }));
    // Still in the DOM for the exit, but out of reach and out of the counts.
    const leaving = screen.getByText("C-2", { selector: ".code" }).closest("li")!;
    expect(leaving).toHaveClass("leaving");
    expect(leaving).toHaveAttribute("aria-hidden", "true");
    expect(leaving).toHaveAttribute("inert");
    expect(screen.queryByText("C-2", { ignore: "[aria-hidden=true] *" })).not.toBeInTheDocument();
    expect(screen.getByRole("heading", { name: /3 Controls apply, of 7/ })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: /You do this . 3/ })).toBeInTheDocument();

    fireEvent.animationEnd(leaving);
    expect(screen.queryByText("C-2")).not.toBeInTheDocument();
    vi.unstubAllGlobals();
  });

  it("removes a Control at once under reduced motion", async () => {
    const user = await setup();
    await user.click(screen.getByRole("checkbox", { name: "On-premises" }));
    await user.click(screen.getByRole("checkbox", { name: "On-premises" }));
    expect(screen.queryByText("C-2")).not.toBeInTheDocument();
  });

  it("says so when the onboarding data can't be loaded", async () => {
    vi.stubGlobal("fetch", mockFetch({ catalogResponse: () => new Response(JSON.stringify({ error: "Only a System Owner, Risk Owner or Admin can create a System" }), { status: 403 }) }));
    render(<OnboardingInterview />);
    expect(await screen.findByRole("alert")).toHaveTextContent("Only a System Owner, Risk Owner or Admin can create a System");
  });

  describe("Information Types (#304)", () => {
    async function toSensitivity() {
      const user = await setup();
      await user.click(screen.getByRole("checkbox", { name: "Software as a service" }));
      await next(user);
      return user;
    }

    it("lists the types to tick above the levels, and sets no floor until one is ticked", async () => {
      await toSensitivity();
      expect(screen.getByRole("checkbox", { name: "Payroll" })).toHaveAccessibleDescription(/Salaries and bank details/);
      expect(screen.getByRole("checkbox", { name: "Source code" })).not.toBeChecked();
      expect(screen.getByRole("radio", { name: "Sensitivity Level: Public" })).toBeEnabled();
    });

    it("disables the levels below the highest ticked type and says why", async () => {
      const user = await toSensitivity();
      await user.click(screen.getByRole("checkbox", { name: "Payroll" }));

      for (const label of ["Public", "Internal", "Sensitive"]) {
        const radio = screen.getByRole("radio", { name: `Sensitivity Level: ${label}` });
        expect(radio).toBeDisabled();
        expect(radio).toHaveAccessibleDescription(/Below the floor \(Payroll\)/);
      }
      expect(screen.getByRole("radio", { name: "Sensitivity Level: Highly Sensitive" })).toBeEnabled();
      expect(screen.getByRole("radio", { name: "Sensitivity Level: Critical Sensitivity" })).toBeEnabled();
      expect(screen.getByRole("note")).toHaveTextContent("Choose Highly Sensitive or higher. Payroll sets the floor.");
    });

    it("offers to raise the level, or to leave the type out, when a ticked type is above the chosen level", async () => {
      const user = await toSensitivity();
      await user.click(screen.getByRole("radio", { name: "Sensitivity Level: Sensitive" }));
      await user.click(screen.getByRole("checkbox", { name: "Payroll" }));

      const alert = screen.getByRole("alert");
      expect(alert).toHaveTextContent("Payroll is Highly Sensitive, above this System's level (Sensitive)");
      await user.click(within(alert).getByRole("button", { name: "Raise to Highly Sensitive" }));
      expect(screen.getByRole("radio", { name: "Sensitivity Level: Highly Sensitive" })).toBeChecked();
      expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    });

    it("unticks the type that sets the floor from the offer", async () => {
      const user = await toSensitivity();
      await user.click(screen.getByRole("radio", { name: "Sensitivity Level: Sensitive" }));
      await user.click(screen.getByRole("checkbox", { name: "Payroll" }));
      await user.click(screen.getByRole("button", { name: "Don't add Payroll" }));
      expect(screen.getByRole("checkbox", { name: "Payroll" })).not.toBeChecked();
      expect(screen.getByRole("radio", { name: "Sensitivity Level: Sensitive" })).toBeChecked();
      expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    });

    it("sends the ticked types with the level, and shows them in the review", async () => {
      const user = await toSensitivity();
      await user.click(screen.getByRole("checkbox", { name: "Payroll" }));
      await user.click(screen.getByRole("checkbox", { name: "Source code" }));
      await user.click(screen.getByRole("radio", { name: "Sensitivity Level: Critical Sensitivity" }));
      await user.click(screen.getByRole("button", { name: "Review" }));

      const rows = screen.getByText("Your answers").closest(".ob-sum") as HTMLElement;
      expect(within(rows).getByText("Information Types").nextElementSibling).toHaveTextContent("Payroll, Source code");
      await nameIt(user, "Payroll system", "Review");
      await user.click(screen.getByRole("button", { name: "Create System" }));

      await waitFor(() => expect(push).toHaveBeenCalledWith("/systems/sys1"));
      expect(postedBody()).toMatchObject({ sensitivityLevel: 5, informationTypeIds: ["it-pay", "it-code"] });
    });

    it("won't create a System whose level is below its types, and says what to do", async () => {
      const user = await toSensitivity();
      await user.click(screen.getByRole("checkbox", { name: "Payroll" }));
      await user.click(screen.getByRole("button", { name: "Review" }));
      await nameIt(user, "Payroll system", "Review");

      expect(screen.getByRole("button", { name: "Create System" })).toBeDisabled();
      expect(screen.getByText(/Raise the Sensitivity Level to match its Information Types/)).toBeInTheDocument();
    });

    it("sends no types when none are ticked", async () => {
      const user = await toSensitivity();
      await user.click(screen.getByRole("button", { name: "Review" }));
      await nameIt(user, "Plain", "Review");
      await user.click(screen.getByRole("button", { name: "Create System" }));
      await waitFor(() => expect(push).toHaveBeenCalled());
      expect(postedBody()).not.toHaveProperty("informationTypeIds");
    });
  });

  describe("About the system (#357)", () => {
    it("asks for the vendor, service and contract details on the first step, and hides the service URL until a Facet needs it", async () => {
      await setupAtAbout();
      for (const label of [
        "System name",
        "Description (optional)",
        "Vendor (optional)",
        "Product and plan (optional)",
        "Data location (optional)",
        "Data processing agreement (optional)",
        "Contract reference (optional)",
        "Contract renewal date (optional)",
        "Notice period in months (optional)",
      ]) {
        expect(screen.getByLabelText(label)).toBeInTheDocument();
      }
      expect(screen.queryByLabelText(/Service URL/)).not.toBeInTheDocument();
    });

    it("asks for a Vendor and service URL once a flagged Facet is picked, and holds Create until they are given", async () => {
      const user = await setup();
      await nameIt(user, "Payroll");
      await user.click(screen.getByRole("checkbox", { name: "Bought as a service" }));
      expect(screen.getByText(/needs a Vendor and a service URL/)).toBeInTheDocument();
      await user.click(screen.getByRole("button", { name: "Review" }));
      expect(screen.getByRole("button", { name: "Create System" })).toBeDisabled();

      await user.click(screen.getByRole("button", { name: "About the system" }));
      await user.selectOptions(await screen.findByLabelText("Vendor (required)"), "Acme Cloud");
      await fill(user, screen.getByLabelText("Service URL (required)"), "https://app.acme.example");
      await user.click(screen.getByRole("button", { name: "Review" }));
      expect(screen.getByRole("button", { name: "Create System" })).toBeEnabled();
    }, LONG_WALKTHROUGH);

    it("links from the Delivery note back to the About step", async () => {
      const user = await setup();
      await user.click(screen.getByRole("checkbox", { name: "Bought as a service" }));
      await user.click(screen.getByRole("button", { name: "Add them in About the system" }));
      expect(await screen.findByLabelText("Service URL (required)")).toBeInTheDocument();
    });

    it("blocks Create on an address that is not http or https", async () => {
      const user = await setup();
      await user.click(screen.getByRole("checkbox", { name: "Bought as a service" }));
      await nameIt(user, "Payroll");
      await user.click(screen.getByRole("button", { name: "About the system" }));
      await user.selectOptions(await screen.findByLabelText("Vendor (required)"), "Acme Cloud");
      await fill(user, screen.getByLabelText("Service URL (required)"), "javascript:alert(1)");
      expect(screen.getByRole("status")).toHaveTextContent("Service URL must be a web address");
      await user.click(screen.getByRole("button", { name: "Review" }));
      expect(screen.getByRole("button", { name: "Create System" })).toBeDisabled();
    }, LONG_WALKTHROUGH);

    it("lists the details on the Review step and sends them in the request", async () => {
      const user = await setup();
      await user.click(screen.getByRole("checkbox", { name: "Bought as a service" }));
      await user.click(screen.getByRole("button", { name: "About the system" }));
      await fill(user, screen.getByLabelText("System name"), "Payroll");
      await user.selectOptions(await screen.findByLabelText("Vendor (required)"), "Acme Cloud");
      await fill(user, screen.getByLabelText("Service URL (required)"), "https://app.acme.example");
      await fill(user, screen.getByLabelText("Product and plan (optional)"), "Premium");
      await user.selectOptions(screen.getByLabelText("Data location (optional)"), "EU_EEA");
      await user.selectOptions(screen.getByLabelText("Data processing agreement (optional)"), "SIGNED");
      await fill(user, screen.getByLabelText("Notice period in months (optional)"), "3");
      await user.click(screen.getByRole("button", { name: "Review" }));

      expect(screen.getByText("https://app.acme.example")).toBeInTheDocument();
      expect(screen.getByText("Premium")).toBeInTheDocument();
      await user.click(screen.getByRole("button", { name: "Create System" }));
      await waitFor(() => expect(push).toHaveBeenCalledWith("/systems/sys1"));
      expect(postedBody()).toMatchObject({
        name: "Payroll",
        vendorId: "v-acme",
        serviceUrl: "https://app.acme.example",
        productPlan: "Premium",
        dataLocation: "EU_EEA",
        dataProcessingAgreement: "SIGNED",
        noticePeriodMonths: 3,
        deploymentFacetIds: ["f-vendor"],
      });
    }, LONG_WALKTHROUGH);

    it("does not send a service URL typed before the flagged Facet was dropped", async () => {
      const user = await setup();
      await user.click(screen.getByRole("checkbox", { name: "Bought as a service" }));
      await user.click(screen.getByRole("button", { name: "About the system" }));
      await fill(user, screen.getByLabelText("System name"), "Payroll");
      await fill(user, screen.getByLabelText("Service URL (required)"), "https://app.acme.example");
      await user.click(screen.getByRole("button", { name: "Delivery" }));
      await user.click(screen.getByRole("checkbox", { name: "Bought as a service" }));
      await user.click(screen.getByRole("checkbox", { name: "On-premises" }));
      await user.click(screen.getByRole("button", { name: "Review" }));
      await user.click(screen.getByRole("button", { name: "Create System" }));
      await waitFor(() => expect(push).toHaveBeenCalled());
      expect(postedBody()).not.toHaveProperty("serviceUrl");
    }, LONG_WALKTHROUGH);
  });
});
