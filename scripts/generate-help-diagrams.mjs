import { copyFile, readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

// Sketchy is a generation tool. The app serves the resulting offline viewer
// and diagram layouts without installing or running its MCP server.
const expectedVersion = "0.2.0";
const upstreamDirectory = process.argv[2];
if (!upstreamDirectory) throw new Error("Pass the installed @ddkbs/sketchy package directory");
const upstream = pathToFileURL(resolve(upstreamDirectory) + "/");
const packageJson = JSON.parse(await readFile(new URL("package.json", upstream), "utf8"));
if (packageJson.name !== "@ddkbs/sketchy" || packageJson.version !== expectedVersion) {
  throw new Error(`Expected @ddkbs/sketchy@${expectedVersion}`);
}

const { parseCompact } = await import(new URL("dist/scene/compact.js", upstream).href);
const { SceneBuilder } = await import(new URL("dist/scene/builder.js", upstream).href);
const { fillScene } = await import(new URL("dist/scene/fill.js", upstream).href);
const { PartIndex } = await import(new URL("dist/parts/index.js", upstream).href);
const { layoutScene } = await import(new URL("dist/layout/index.js", upstream).href);
const parts = await PartIndex.load();
const diagrams = new URL("../docs/help-diagrams/", import.meta.url);
const ids = ["control-applicability", "staged-evaluation", "check-up-handoff"];

for (const id of ids) {
  const source = await readFile(new URL(`${id}.scene`, diagrams), "utf8");
  const builder = new SceneBuilder(parts);
  await fillScene(builder, parseCompact(source));
  const scene = await layoutScene(builder.scene, parts);
  await writeFile(new URL(`${id}.json`, diagrams), JSON.stringify(scene) + "\n");
}

for (const [source, destination] of [
  ["build/standalone.html", "sketchy-viewer.html"],
  ["LICENSE", "SKETCHY-LICENSE"],
  ["THIRD_PARTY_NOTICES.md", "SKETCHY-THIRD-PARTY-NOTICES.md"],
]) {
  await copyFile(new URL(source, upstream), new URL(destination, diagrams));
}
