// @vitest-environment node
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { UserRole } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { getPolicyApprovalTasks, policyApprovalRowFor } from "@/lib/policy-approval-tasks";

/** The Admin queue of Organization Policy versions waiting for approval (#611): one row per submitted version, for every Admin. */

const suffix = `${process.pid}${Date.now()}`;
const users: Record<string, string> = {};
let controlId: string;
let policyId: string;
let draftId: string;
let submittedId: string;

beforeAll(async () => {
  const roles: Record<string, UserRole> = { admin: "ADMIN", admin2: "ADMIN", cm: "COMPLIANCE_MANAGER", owner: "SYSTEM_OWNER" };
  for (const [key, role] of Object.entries(roles)) users[key] = (await prisma.user.create({ data: { email: `test-611t-${key}-${suffix}@example.com`, name: `Test 611t ${key}`, role } })).id;
  controlId = (await prisma.control.create({ data: { code: `TEST611T-${suffix}`, title: "Test 611t", description: "x", category: "Security", applicability: "ORGANIZATIONAL" } })).id;
  policyId = (
    await prisma.organizationPolicy.create({
      data: { title: `Test 611t Policy ${suffix}`, ownerId: users.owner, audience: "ALL_USERS", audienceRoles: [], createdById: users.admin, controls: { create: [{ controlId }] } },
    })
  ).id;
  draftId = (await prisma.organizationPolicyVersion.create({ data: { policyId, state: "DRAFT", documentUrl: "https://docs.example.test/t", authorId: users.admin } })).id;
  submittedId = (
    await prisma.organizationPolicyVersion.create({
      data: { policyId, state: "SUBMITTED", documentUrl: "https://docs.example.test/t2", authorId: users.admin, submittedById: users.admin, submittedAt: new Date() },
    })
  ).id;
});

afterAll(async () => {
  await prisma.organizationPolicy.deleteMany({ where: { id: policyId } });
  await prisma.control.deleteMany({ where: { id: controlId } });
  await prisma.user.deleteMany({ where: { id: { in: Object.values(users) } } });
});

describe("getPolicyApprovalTasks (#611)", () => {
  const mine = async (id: string, role: UserRole) => (await getPolicyApprovalTasks({ id, role })).filter((row) => row.id === `${submittedId}:policy-approval`);

  it("gives every Admin a row for a submitted version: to decide for another Admin, waiting for the Admin who submitted it", async () => {
    const other = await mine(users.admin2, "ADMIN");
    expect(other).toEqual([
      expect.objectContaining({
        kind: "Policy approval",
        title: `Test 611t Policy ${suffix}`,
        status: "To decide",
        tone: "accent",
        href: `/organization/policies/${policyId}`,
        subtitle: "New version submitted by Test 611t admin",
      }),
    ]);
    const author = await mine(users.admin, "ADMIN");
    expect(author).toHaveLength(1);
    // Another active Admin exists (admin2), so the author waits for them.
    expect(author[0]).toMatchObject({ status: "Waiting for another Admin", tone: "neutral" });
  });

  it("gives nobody but an Admin a row, and no row for a draft", async () => {
    expect(await getPolicyApprovalTasks({ id: users.cm, role: "COMPLIANCE_MANAGER" })).toEqual([]);
    expect(await getPolicyApprovalTasks({ id: users.owner, role: "SYSTEM_OWNER" })).toEqual([]);
    const rows = await getPolicyApprovalTasks({ id: users.admin2, role: "ADMIN" });
    expect(rows.some((row) => row.id.startsWith(draftId))).toBe(false);
  });

  it("drops the row once the version is decided", async () => {
    // Sent back to draft (the policy's own draft is removed first: at most one draft per policy).
    await prisma.organizationPolicyVersion.delete({ where: { id: draftId } });
    await prisma.organizationPolicyVersion.update({ where: { id: submittedId }, data: { state: "DRAFT", submittedById: null, submittedAt: null } });
    expect(await mine(users.admin2, "ADMIN")).toEqual([]);
    await prisma.organizationPolicyVersion.delete({ where: { id: submittedId } });
  });
});

describe("policyApprovalRowFor (#611)", () => {
  const version = { submittedById: "a1", submitterName: "Ada" };
  it("says what an Admin can do: decide, wait for another Admin, or that there is no other Admin", () => {
    expect(policyApprovalRowFor("a2", version, true)).toMatchObject({ status: "To decide", tone: "accent" });
    expect(policyApprovalRowFor("a2", version, false)).toMatchObject({ status: "To decide" });
    expect(policyApprovalRowFor("a1", version, true)).toMatchObject({ status: "Waiting for another Admin", tone: "neutral" });
    const alone = policyApprovalRowFor("a1", version, false);
    expect(alone).toMatchObject({ status: "No other Admin can approve this", tone: "warn" });
    expect(alone.subtitle).toMatch(/add another Admin/);
  });
});
