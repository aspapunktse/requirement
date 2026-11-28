import type { UserRole } from "@prisma/client";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { prisma } from "@/lib/prisma";
import { requestAs } from "@/test/provider-fixtures";
import { allowedValueErrors, extensibleValueNotes } from "@/lib/oscal/allowed-values";
import { schemaErrors } from "@/lib/oscal/validate";
import { GET } from "../[id]/oscal-catalog/route";

/** GET /api/frameworks/[id]/oscal-catalog (#471). Fixtures are non-base Frameworks created here and removed in afterAll. */

const SUFFIX = `${process.pid}-${Date.now()}`;
const ROLES: UserRole[] = ["ADMIN", "COMPLIANCE_MANAGER", "SYSTEM_OWNER", "RISK_OWNER", "REVIEWER", "BUSINESS_RISK_OWNER", "VIEWER"];
const TEXT = `Test 471 requirement text ${SUFFIX}`;
const ctxFor = (id: string) => ({ params: Promise.resolve({ id }) }) as never;
const call = (id: string, userId: string | null) => GET(requestAs(`/api/frameworks/${id}/oscal-catalog`, userId, "GET"), ctxFor(id));

describe("GET /api/frameworks/[id]/oscal-catalog (#471)", () => {
  const userIds: Record<string, string> = {};
  const frameworkIds: string[] = [];
  let paraphraseId: string;
  let quotableId: string;
  let draftId: string;

  beforeAll(async () => {
    for (const role of ROLES) {
      userIds[role] = (await prisma.user.create({ data: { email: `test-471-${role}-${SUFFIX}@example.com`, name: `Test 471 ${role}`, role } })).id;
    }
    const make = async (label: string, data: { licensing?: "PARAPHRASE_ONLY" | "QUOTABLE"; status: "PUBLISHED" | "DRAFT" }) => {
      const fw = await prisma.framework.create({
        data: {
          name: `Test 471 ${label} ${SUFFIX}`,
          version: "2026",
          ...data,
          requirements: { create: [{ code: "T-1", section: "Sec 1", title: "First", text: TEXT }, { code: "T-2", section: "Sec 2", title: "Second", text: TEXT }] },
        },
      });
      frameworkIds.push(fw.id);
      return fw.id;
    };
    paraphraseId = await make("Default", { status: "PUBLISHED" });
    quotableId = await make("Quotable", { licensing: "QUOTABLE", status: "PUBLISHED" });
    draftId = await make("Draft", { status: "DRAFT" });
  });

  afterAll(async () => {
    await prisma.requirement.deleteMany({ where: { frameworkId: { in: frameworkIds } } });
    await prisma.framework.deleteMany({ where: { id: { in: frameworkIds } } });
    await prisma.user.deleteMany({ where: { id: { in: Object.values(userIds) } } });
  });

  it("refuses a request with no signed-in user with 401", async () => {
    expect((await call(paraphraseId, null)).status).toBe(401);
  });

  it.each(ROLES)("lets a signed-in %s download a Published Framework's catalog, valid, with no text by default", async (role) => {
    const response = await call(paraphraseId, userIds[role]);
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toContain("application/json");
    expect(response.headers.get("content-disposition")).toMatch(/^attachment; filename="oscal-catalog-Test-471-Default-[A-Za-z0-9._-]+-2026-\d{4}-\d\d-\d\d\.json"$/);
    const body = await response.json();
    expect(schemaErrors("catalog", body)).toEqual([]);
    expect(allowedValueErrors("catalog", body)).toEqual([]);
    expect(extensibleValueNotes("catalog", body)).toEqual([]);
    expect(JSON.stringify(body)).not.toContain(TEXT);
    expect(body.catalog.metadata.props).toContainEqual(expect.objectContaining({ name: "licensing", value: "codes-and-titles" }));
    expect(body.catalog.groups.map((g: { controls: unknown[] }) => g.controls.length)).toEqual([1, 1]);
  });

  it("includes the full text of a QUOTABLE Framework and records it", async () => {
    const body = await (await call(quotableId, userIds.VIEWER)).json();
    expect(schemaErrors("catalog", body)).toEqual([]);
    expect(JSON.stringify(body).split(TEXT)).toHaveLength(3);
    expect(body.catalog.metadata.props).toContainEqual(expect.objectContaining({ name: "licensing", value: "full-text" }));
  });

  it("gives a fresh uuid per download and the same document id", async () => {
    const a = await (await call(quotableId, userIds.VIEWER)).json();
    const b = await (await call(quotableId, userIds.ADMIN)).json();
    expect(a.catalog.uuid).not.toBe(b.catalog.uuid);
    expect(a.catalog.metadata["document-ids"]).toEqual(b.catalog.metadata["document-ids"]);
    expect(JSON.stringify(a)).not.toContain(quotableId);
  });

  it("answers 404 for a Draft Framework, even to an Admin, and for an unknown id", async () => {
    expect((await call(draftId, userIds.ADMIN)).status).toBe(404);
    expect((await call(draftId, userIds.VIEWER)).status).toBe(404);
    expect((await call("no-such-framework", userIds.ADMIN)).status).toBe(404);
  });
});
