// @vitest-environment node
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

const script = path.resolve(__dirname, "check-dependency-cycles.mjs");
let project: string;

beforeEach(() => {
  project = fs.mkdtempSync(path.join(os.tmpdir(), "dependency-cycles-"));
  fs.writeFileSync(path.join(project, "tsconfig.json"), JSON.stringify({
    compilerOptions: { allowJs: true, module: "esnext", moduleResolution: "bundler", paths: { "@/*": ["./src/*"] } },
  }));
});

afterEach(() => {
  fs.rmSync(project, { recursive: true, force: true });
});

function check(files: Record<string, string>) {
  for (const [file, text] of Object.entries(files)) {
    const destination = path.join(project, "src", file);
    fs.mkdirSync(path.dirname(destination), { recursive: true });
    fs.writeFileSync(destination, text);
  }
  const result = spawnSync(process.execPath, [script], { cwd: project, encoding: "utf8" });
  if (result.error) throw result.error;
  return result;
}

describe("dependency cycle check", () => {
  it("accepts an acyclic production graph and excludes test and generated sources", () => {
    const result = check({
      "app/main.ts": 'import "@/lib/value";',
      "lib/value.ts": 'import "../test/helper"; export const value = 1;',
      "test/helper.ts": 'import "../app/main";',
      "app/__tests__/cycle.ts": 'import "../main"; import "./cycle";',
      "app/main.test.ts": 'import "./main.test";',
      "app/main.spec.tsx": 'import "./main.spec";',
      "app/generated/cycle.ts": 'import "./cycle";',
      "app/cycle.d.ts": 'import "./cycle";',
    });
    expect(result.status).toBe(0);
    expect(result.stdout).toContain("2 production source files");
  });

  it("reports a file cycle through aliases, index resolution, and re-exports", () => {
    const result = check({
      "lib/a.ts": '\nimport { B } from "@/lib/b"; export const A = () => B;',
      "lib/b/index.ts": 'export { A as B } from "../a.js";',
    });
    expect(result.status).toBe(1);
    expect(result.stderr).toContain("File dependency cycle: src/lib/a.ts -> src/lib/b/index.ts -> src/lib/a.ts");
    expect(result.stderr).toContain('src/lib/a.ts:2 imports "@/lib/b"');
    expect(result.stderr).not.toContain("Module dependency cycle");
  });

  it("ignores type-only file cycles within a module", () => {
    const result = check({
      "lib/a.ts": 'import type { B } from "@/lib/b"; export type A = B;',
      "lib/b.ts": 'export { type A as B } from "./a";',
    });
    expect(result.status).toBe(0);
  });

  it("reports a module cycle even when its individual file edges are acyclic", () => {
    const result = check({
      "app/main.ts": 'export const page = import("../lib/render");',
      "app/types.ts": "export type Page = string;",
      "lib/render.ts": 'export type Rendered = import("../app/types").Page;',
    });
    expect(result.status).toBe(1);
    expect(result.stderr).toContain("Module dependency cycle: src/app -> src/lib -> src/app");
    expect(result.stderr).toContain("src/app/main.ts:1");
    expect(result.stderr).toContain("src/lib/render.ts:1");
    expect(result.stderr).not.toContain("File dependency cycle");
  });

  it("reports a CommonJS self-import", () => {
    const result = check({ "lib/self.cjs": 'module.exports = require("./self.cjs");' });
    expect(result.status).toBe(1);
    expect(result.stderr).toContain("File dependency cycle: src/lib/self.cjs -> src/lib/self.cjs");
  });

  it("fails clearly when src has no production files", () => {
    const result = check({ "test/only.test.ts": "export {};" });
    expect(result.status).toBe(1);
    expect(result.stderr).toContain("No production JavaScript or TypeScript files found under src");
  });
});
