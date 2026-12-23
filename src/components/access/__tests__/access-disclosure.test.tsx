import { renderToStaticMarkup } from "react-dom/server";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { prisma } from "@/lib/prisma";

const acting = vi.hoisted(() => ({ userId: null as string | null }));
vi.mock("@/lib/acting-user", async (importOriginal) => {
  const original = await importOriginal<typeof import("@/lib/acting-user")>();
  return { ...original, getActingUser: async () => (acting.userId ? prisma.user.findUnique({ where: { id: acting.userId } }) : null) };
});

import SystemPage from "@/app/systems/[id]/page";
import ProcessingPage from "@/app/systems/[id]/processing/page";

/** A record that exists but is forbidden renders exactly what a missing one does (#506): no name, owner or hint. */
const SUFFIX = `${process.pid}-${Date.now()}`;
const userIds: string[] = [];
let systemId: string;

beforeAll(async () => {
  const make = async (name: string, role: "VIEWER" | "SYSTEM_OWNER") => {
    const user = await prisma.user.create({ data: { email: `test-506-hidden-${name}-${SUFFIX}@example.com`, name: `Test506 hidden ${name}`, role } });
    userIds.push(user.id);
    return user.id;
  };
  const owner = await make("owner", "SYSTEM_OWNER");
  acting.userId = await make("viewer", "VIEWER");
  systemId = (await prisma.system.create({ data: { name: `Test506 secret System ${SUFFIX}`, ownerId: owner } })).id;
});

afterAll(async () => {
  await prisma.system.deleteMany({ where: { id: systemId } });
  await prisma.user.deleteMany({ where: { id: { in: userIds } } });
});

describe.each([
  ["the System page", SystemPage],
  ["its personal data page", ProcessingPage],
])("%s", (_, Page) => {
  const render = async (id: string) =>
    renderToStaticMarkup(await (Page as (props: unknown) => Promise<React.ReactElement>)({ params: Promise.resolve({ id }), searchParams: Promise.resolve({}) }));

  it("says the same thing about a System the reader can't see and one that doesn't exist", async () => {
    const hidden = await render(systemId);
    expect(hidden).toBe(await render("no-such-system"));
    expect(hidden).not.toContain("secret System");
    expect(hidden).not.toContain("hidden owner");
    expect(hidden).not.toContain("Who can");
  });
});
