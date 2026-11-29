// @vitest-environment node
import { createHash, randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { prisma } from "@/lib/prisma";
import { requestAs } from "@/test/provider-fixtures";
import { GET } from "../diagrams/[id]/route";

let viewerId: string | undefined;

beforeAll(async () => {
  const viewer = await prisma.user.create({
    data: {
      name: "Test Help diagram Viewer",
      email: `test-help-diagram-${randomUUID()}@example.test`,
      role: "VIEWER",
    },
  });
  viewerId = viewer.id;
});

afterAll(async () => {
  if (viewerId) await prisma.user.deleteMany({ where: { id: viewerId } });
  await prisma.$disconnect();
});

function getDiagram(id: string, userId: string | null) {
  return GET(requestAs(`/help/diagrams/${encodeURIComponent(id)}`, userId, "GET"), {
    params: Promise.resolve({ id }),
  });
}

describe("Help diagram viewer", () => {
  it("requires a signed-in user", async () => {
    expect((await getDiagram("control-applicability", null)).status).toBe(401);
  });

  it("only allows known diagram IDs", async () => {
    expect((await getDiagram("../README", viewerId!)).status).toBe(404);
    expect((await getDiagram("constructor", viewerId!)).status).toBe(404);
  });

  it.each([
    ["control-applicability", "Which Controls apply to a System?", 4],
    ["staged-evaluation", "Staged evaluation: Standard and Enhanced", 5],
    ["check-up-handoff", "Who acts on a Check-up?", 4],
  ])("serves the offline %s walkthrough to a Viewer", async (id, title, stepCount) => {
    const response = await getDiagram(id, viewerId!);
    expect(response.status).toBe(200);
    expect(response.headers.get("Content-Type")).toBe("text/html; charset=utf-8");
    expect(response.headers.get("Cache-Control")).toBe("private, no-store");

    const html = await response.text();
    const code = /<script type="module" crossorigin>([\s\S]*?)<\/script>/.exec(html)?.[1];
    expect(code).toBeTruthy();
    const hash = createHash("sha256").update(code!).digest("base64");
    const csp = response.headers.get("Content-Security-Policy");
    expect(csp).toContain(`script-src 'sha256-${hash}'`);
    expect(csp).toContain("sandbox allow-scripts;");
    expect(csp).toContain("default-src 'none'");

    const json = /<script type="application\/json" id="sketchy-scene">([\s\S]*?)<\/script>/.exec(html)?.[1];
    const scene = JSON.parse(json!);
    expect(scene.title.lines.join(" ")).toBe(title);
    expect(scene.steps).toHaveLength(stepCount);
  });
});
