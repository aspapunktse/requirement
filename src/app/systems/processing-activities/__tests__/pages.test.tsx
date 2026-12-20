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

// The minimal pages (#646). They never touch the Privacy Review Group setting, so they can run beside the route tests.
const suffix = `${process.pid}-${Date.now()}`;

describe("the Processing Activity pages", () => {
  const ids = { owner: "", stranger: "", activity: "" };

  beforeAll(async () => {
    ids.owner = (await prisma.user.create({ data: { email: `test-646p-owner-${suffix}@example.com`, name: "Test 646p Owner", role: "SYSTEM_OWNER" } })).id;
    ids.stranger = (await prisma.user.create({ data: { email: `test-646p-stranger-${suffix}@example.com`, name: "Test 646p Stranger", role: "VIEWER" } })).id;
    ids.activity = (
      await prisma.processingActivity.create({
        data: { name: `Test 646p Hiring ${suffix}`, purpose: "Recruit", ownerId: ids.owner, categoriesOfPeople: "Applicants", retention: "6 months", recipients: "", createdById: ids.owner },
      })
    ).id;
  });

  afterAll(async () => {
    await prisma.processingActivity.deleteMany({ where: { id: ids.activity } });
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
    acting.userId = ids.stranger;
    await expect(ProcessingActivityPage({ params: Promise.resolve({ id: ids.activity }) } as never)).rejects.toThrow("NOT_FOUND");
    await expect(EditProcessingActivityPage({ params: Promise.resolve({ id: ids.activity }) } as never)).rejects.toThrow("NOT_FOUND");
  });
});
