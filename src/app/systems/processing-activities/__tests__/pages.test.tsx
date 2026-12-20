import { renderToStaticMarkup } from "react-dom/server";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { prisma } from "@/lib/prisma";

const acting = vi.hoisted(() => ({ userId: null as string | null }));
vi.mock("@/lib/acting-user", async (importOriginal) => {
  const original = await importOriginal<typeof import("@/lib/acting-user")>();
  return { ...original, getActingUser: async () => (acting.userId ? prisma.user.findUnique({ where: { id: acting.userId } }) : null) };
});
vi.mock("next/navigation", () => ({ notFound: () => { throw new Error("NOT_FOUND"); }, useRouter: () => ({ push: () => {}, refresh: () => {} }) }));

import ProcessingActivitiesPage from "../page";
import ProcessingActivityPage from "../[id]/page";
import EditProcessingActivityPage from "../[id]/edit/page";
import SystemProcessingPage from "../../[id]/processing/page";

// The minimal pages (#646). They never touch the Privacy Review Group setting, so they can run beside the route tests.
const suffix = `${process.pid}-${Date.now()}`;

describe("the Processing Activity pages", () => {
  const ids = { owner: "", stranger: "", activity: "", system: "", draft: "" };

  beforeAll(async () => {
    ids.owner = (await prisma.user.create({ data: { email: `test-646p-owner-${suffix}@example.com`, name: "Test 646p Owner", role: "SYSTEM_OWNER" } })).id;
    ids.stranger = (await prisma.user.create({ data: { email: `test-646p-stranger-${suffix}@example.com`, name: "Test 646p Stranger", role: "VIEWER" } })).id;
    ids.system = (await prisma.system.create({ data: { name: `Test 648p Visible ${suffix}`, ownerId: ids.owner, status: "ONBOARDED" } })).id;
    ids.draft = (await prisma.system.create({ data: { name: `Test 648p Draft ${suffix}`, ownerId: ids.owner, status: "DRAFT" } })).id;
    ids.activity = (
      await prisma.processingActivity.create({
        data: {
          name: `Test 646p Hiring ${suffix}`,
          purpose: "Recruit",
          ownerId: ids.owner,
          categoriesOfPeople: "Applicants",
          retention: "6 months",
          recipients: "",
          createdById: ids.owner,
          systems: { create: [{ systemId: ids.system }] },
        },
      })
    ).id;
  });

  afterAll(async () => {
    await prisma.processingActivity.deleteMany({ where: { id: ids.activity } });
    await prisma.system.deleteMany({ where: { id: { in: [ids.system, ids.draft] } } });
    await prisma.user.deleteMany({ where: { id: { in: [ids.owner, ids.stranger] } } });
  });

  it("lists the activity for its owner and not for a stranger", async () => {
    acting.userId = ids.owner;
    expect(renderToStaticMarkup(await ProcessingActivitiesPage({ searchParams: Promise.resolve({}) } as never))).toContain(`Test 646p Hiring ${suffix}`);
    acting.userId = ids.stranger;
    expect(renderToStaticMarkup(await ProcessingActivitiesPage({ searchParams: Promise.resolve({}) } as never))).not.toContain(`Test 646p Hiring ${suffix}`);
  });

  it("says the activity was handed over after a save that leaves the list", async () => {
    acting.userId = ids.owner;
    expect(renderToStaticMarkup(await ProcessingActivitiesPage({ searchParams: Promise.resolve({ saved: "handed" }) } as never))).toContain("no longer in your list");
  });

  it("shows the detail and the Edit link to the owner, and 'not found' to a stranger", async () => {
    acting.userId = ids.owner;
    const html = renderToStaticMarkup(await ProcessingActivityPage({ params: Promise.resolve({ id: ids.activity }) } as never));
    expect(html).toContain("Recruit");
    expect(html).toContain("Edit");
    expect(html).toContain("History");
    expect(html).toContain("Needs screening");
    expect(html).toContain("Not screened yet");
    expect(html).not.toContain("Record decision");
    acting.userId = ids.stranger;
    await expect(ProcessingActivityPage({ params: Promise.resolve({ id: ids.activity }) } as never)).rejects.toThrow("NOT_FOUND");
    await expect(EditProcessingActivityPage({ params: Promise.resolve({ id: ids.activity }) } as never)).rejects.toThrow("NOT_FOUND");
  });

  it("shows a decision, its reason and the assessment link to a reader, and the state on the list", async () => {
    await prisma.processingActivityDecision.createMany({
      data: [
        { activityId: ids.activity, cycle: 1, step: "SCREENING", outcome: "DPIA_REQUIRED", reason: "Profiling at scale", deciderId: ids.stranger },
        { activityId: ids.activity, cycle: 1, step: "DPIA", outcome: "APPROVED_WITH_CONDITIONS", reason: "Keep it encrypted", assessmentUrl: "https://docs.example.org/dpia-1", deciderId: ids.stranger },
      ],
    });
    acting.userId = ids.owner;
    const html = renderToStaticMarkup(await ProcessingActivityPage({ params: Promise.resolve({ id: ids.activity }) } as never));
    expect(html).toContain("DPIA decided");
    expect(html).toContain("Approved with conditions");
    expect(html).toContain("Keep it encrypted");
    expect(html).toContain('href="https://docs.example.org/dpia-1"');
    expect(renderToStaticMarkup(await ProcessingActivitiesPage({ searchParams: Promise.resolve({}) } as never))).toContain("DPIA decided");
  });

  it("opens the activity named by ?selected= beside the register, only when the reader may read it", async () => {
    acting.userId = ids.owner;
    const html = renderToStaticMarkup(await ProcessingActivitiesPage({ searchParams: Promise.resolve({ selected: ids.activity }) } as never));
    expect(html).toContain("Recruit");
    expect(html).toContain('aria-current="true"');
    acting.userId = ids.stranger;
    const hidden = renderToStaticMarkup(await ProcessingActivitiesPage({ searchParams: Promise.resolve({ selected: ids.activity }) } as never));
    expect(hidden).not.toContain("Recruit");
    expect(hidden).toContain("Pick an activity from the register.");
  });

  it("shows the activities of a System on its processing page, and 'not found' for a System the reader can't see", async () => {
    acting.userId = ids.owner;
    const html = renderToStaticMarkup(await SystemProcessingPage({ params: Promise.resolve({ id: ids.system }), searchParams: Promise.resolve({ selected: ids.activity }) } as never));
    expect(html).toContain(`Personal data on Test 648p Visible ${suffix}`);
    expect(html).toContain(`Test 646p Hiring ${suffix}`);
    expect(html).toContain("Recruit");
    expect(html).toContain("Declare an activity");
    acting.userId = ids.stranger;
    const strangerHtml = renderToStaticMarkup(await SystemProcessingPage({ params: Promise.resolve({ id: ids.system }), searchParams: Promise.resolve({}) } as never));
    expect(strangerHtml).toContain("No Processing Activity you can read");
    expect(strangerHtml).not.toContain(`Test 646p Hiring ${suffix}`);
    const hiddenHtml = renderToStaticMarkup(await SystemProcessingPage({ params: Promise.resolve({ id: ids.draft }), searchParams: Promise.resolve({}) } as never));
    expect(hiddenHtml).toContain("System not found");
    expect(hiddenHtml).not.toContain(`Test 648p Draft ${suffix}`);
  });
});
