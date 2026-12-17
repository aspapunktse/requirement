import path from "node:path";
import ts from "typescript";

const root = process.cwd();
const src = path.join(root, "src");
const configPath = path.join(root, "tsconfig.json");
const sourceExtensions = [".ts", ".tsx", ".mts", ".cts", ".js", ".jsx", ".mjs", ".cjs"];

function projectPath(file) {
  return path.relative(root, file).split(path.sep).join("/");
}

function isProductionSource(file) {
  const relative = projectPath(file);
  return !relative.startsWith("src/test/") &&
    !/\/(?:__tests__|__mocks__|generated)\//.test(relative) &&
    !/\.(?:d|test|spec|generated)\.[^/]+$/.test(relative);
}

function importsIn(source, options) {
  const imports = [];

  function record(literal, typeOnly = false, mode) {
    if (!literal || !ts.isStringLiteralLike(literal)) return;
    const { line } = source.getLineAndCharacterOfPosition(literal.getStart(source));
    imports.push({ specifier: literal.text, typeOnly, mode, line: line + 1 });
  }

  function inlineTypesOnly(clause) {
    return !options.verbatimModuleSyntax && clause?.elements.length > 0 &&
      clause.elements.every((element) => element.isTypeOnly);
  }

  function visit(node) {
    if (ts.isImportDeclaration(node)) {
      const clause = node.importClause;
      const bindings = clause?.namedBindings;
      const inline = !clause?.name && bindings && ts.isNamedImports(bindings) && inlineTypesOnly(bindings);
      record(node.moduleSpecifier, clause?.isTypeOnly || inline);
    } else if (ts.isExportDeclaration(node)) {
      const clause = node.exportClause;
      record(node.moduleSpecifier, node.isTypeOnly || (clause && ts.isNamedExports(clause) && inlineTypesOnly(clause)));
    } else if (ts.isImportEqualsDeclaration(node) && ts.isExternalModuleReference(node.moduleReference)) {
      record(node.moduleReference.expression, node.isTypeOnly, ts.ModuleKind.CommonJS);
    } else if (ts.isImportTypeNode(node) && ts.isLiteralTypeNode(node.argument)) {
      record(node.argument.literal, true);
    } else if (ts.isCallExpression(node)) {
      if (node.expression.kind === ts.SyntaxKind.ImportKeyword) {
        record(node.arguments[0], false, ts.ModuleKind.ESNext);
      } else if (ts.isIdentifier(node.expression) && node.expression.text === "require") {
        record(node.arguments[0], false, ts.ModuleKind.CommonJS);
      }
    }
    ts.forEachChild(node, visit);
  }

  visit(source);
  return imports;
}

function addEdge(graph, from, to, reference) {
  if (!graph.has(from)) graph.set(from, new Map());
  const targets = graph.get(from);
  if (!targets.has(to)) targets.set(to, reference);
}

function findCycle(graph) {
  const visited = new Set();
  const active = new Map();

  function walk(node) {
    visited.add(node);
    active.set(node, active.size);

    for (const target of graph.get(node)?.keys() ?? []) {
      if (active.has(target)) {
        const chain = [...active.keys()].slice(active.get(target));
        return [...chain, target];
      }
      if (!visited.has(target)) {
        const cycle = walk(target);
        if (cycle) return cycle;
      }
    }

    active.delete(node);
    return null;
  }

  for (const node of graph.keys()) {
    if (visited.has(node)) continue;
    const cycle = walk(node);
    if (cycle) return cycle;
  }
  return null;
}

function reportCycle(label, graph) {
  const cycle = findCycle(graph);
  if (!cycle) return false;

  console.error(`${label}: ${cycle.join(" -> ")}`);
  for (let index = 1; index < cycle.length; index += 1) {
    const { from, to, line, specifier } = graph.get(cycle[index - 1]).get(cycle[index]);
    console.error(`  ${from}:${line} imports "${specifier}" -> ${to}`);
  }
  return true;
}

function checkCycles() {
  const config = ts.readConfigFile(configPath, ts.sys.readFile);
  if (config.error) throw new Error(ts.flattenDiagnosticMessageText(config.error.messageText, "\n"));

  const { options, errors } = ts.parseJsonConfigFileContent(config.config, ts.sys, root, undefined, configPath);
  const files = ts.sys.readDirectory(src, sourceExtensions).filter(isProductionSource).sort();
  if (files.length === 0) throw new Error("No production JavaScript or TypeScript files found under src.");
  if (errors.length > 0) {
    throw new Error(errors.map((error) => ts.flattenDiagnosticMessageText(error.messageText, "\n")).join("\n"));
  }

  const sources = new Set(files.map(projectPath));
  const cache = ts.createModuleResolutionCache(root, (file) => file, options);
  const fileGraph = new Map();
  const moduleGraph = new Map();

  for (const file of files) {
    const from = projectPath(file);
    const fromModule = from.split("/").slice(0, 2).join("/");
    const text = ts.sys.readFile(file);
    if (text === undefined) throw new Error(`Could not read ${from}.`);

    const source = ts.createSourceFile(file, text, ts.ScriptTarget.Latest);
    for (const { specifier, typeOnly, mode, line } of importsIn(source, options)) {
      const { resolvedModule } = ts.resolveModuleName(specifier, file, options, ts.sys, cache, undefined, mode);
      if (!resolvedModule) continue;
      const to = projectPath(resolvedModule.resolvedFileName);
      if (!sources.has(to)) continue;

      const reference = { from, to, line, specifier };
      // Type-only imports still couple top-level modules.
      if (!typeOnly) addEdge(fileGraph, from, to, reference);
      const toModule = to.split("/").slice(0, 2).join("/");
      if (fromModule !== toModule) addEdge(moduleGraph, fromModule, toModule, reference);
    }
  }

  const fileCycle = reportCycle("File dependency cycle", fileGraph);
  const moduleCycle = reportCycle("Module dependency cycle", moduleGraph);
  if (fileCycle || moduleCycle) return false;

  console.log(`No file or module dependency cycles in ${files.length} production source files.`);
  return true;
}

try {
  if (!checkCycles()) process.exitCode = 1;
} catch (error) {
  console.error(`Dependency cycle check failed: ${error.message}`);
  process.exitCode = 1;
}
