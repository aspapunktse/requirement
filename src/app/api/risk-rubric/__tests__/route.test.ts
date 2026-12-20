import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { prisma } from "@/lib/prisma";
import { requestAs } from "@/test/provider-fixtures";
import { GET } from "../route";

/** The rubric version 1 that a migration seeds (#634): present on a migrated, unseeded database. */
describe("GET /api/risk-rubric", () => {
  let userId: string;
  beforeAll(async () => {
    userId = (await prisma.user.create({ data: { email: `test-634-rubric-${process.pid}-${Date.now()}@example.com`, name: "Test 634 rubric", role: "VIEWER" } })).id;
  });
  afterAll(async () => {
    await prisma.user.delete({ where: { id: userId } });
  });

  it("refuses nobody signed in", async () => {
    expect((await GET(requestAs("/api/risk-rubric", null, "GET"))).status).toBe(401);
  });

  it("serves the rubric: likelihood 1-5 and impact 1-5, each with a label", async () => {
    const response = await GET(requestAs("/api/risk-rubric", userId, "GET"));
    expect(response.status).toBe(200);
    const { rubric } = await response.json();
    expect(rubric.version).toBeGreaterThanOrEqual(1);
    for (const axis of ["LIKELIHOOD", "IMPACT"]) {
      const levels = rubric.levels.filter((l: { axis: string }) => l.axis === axis);
      expect(levels.map((l: { level: number }) => l.level)).toEqual([1, 2, 3, 4, 5]);
      expect(levels.every((l: { label: string }) => l.label.length > 0)).toBe(true);
    }
  });

  it("has version 1 seeded, with its ten levels, as the migration seeds it", async () => {
    const v1 = await prisma.riskRubric.findUniqueOrThrow({ where: { version: 1 }, include: { levels: true } });
    expect(v1.levels).toHaveLength(10);
    expect(v1.levels.find((l) => l.axis === "LIKELIHOOD" && l.level === 5)?.label).toBe("Almost certain");
    expect(v1.levels.find((l) => l.axis === "IMPACT" && l.level === 1)?.label).toBe("Negligible");
  });
});
