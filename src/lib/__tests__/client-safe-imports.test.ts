import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

// Modules a "use client" component imports for Risk appetite and ratings (#636). Their value imports, followed all the way down,
// must never reach Prisma or the database-reading modules, or the client bundle pulls in `new PrismaClient`.
const ENTRY_POINTS = ["risk-appetite-text", "risk-rating-rules", "risk-source", "risk-roles", "status-tones"];
const FORBIDDEN = ["@/lib/prisma", "@prisma/client", "@/lib/app-settings", "@/lib/risk-appetite", "node:"];

function valueImports(file: string): string[] {
  const source = readFileSync(file, "utf-8");
  const found: string[] = [];
  for (const match of source.matchAll(/^(?:import|export)\s+(type\s+)?[^;]*?from\s+"([^"]+)"/gm)) if (!match[1]) found.push(match[2]);
  return found;
}

function reachable(entry: string, seen = new Set<string>()): Set<string> {
  const file = join(process.cwd(), "src", "lib", `${entry}.ts`);
  if (seen.has(entry) || !existsSync(file)) return seen;
  seen.add(entry);
  for (const spec of valueImports(file)) {
    if (spec.startsWith("@/lib/")) reachable(spec.slice("@/lib/".length), seen);
    else seen.add(`pkg:${spec}`);
  }
  return seen;
}

describe("client-safe Risk appetite modules (#636)", () => {
  it.each(ENTRY_POINTS)("%s reaches no Prisma, App Setting or server module", (entry) => {
    const reached = [...reachable(entry)].map((name) => (name.startsWith("pkg:") ? name.slice(4) : `@/lib/${name}`));
    expect(reached.filter((name) => FORBIDDEN.includes(name) || name.startsWith("node:"))).toEqual([]);
  });
});
