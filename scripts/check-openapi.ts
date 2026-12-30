import fs from "node:fs";
import path from "node:path";

const HTTP_METHODS = new Set(["get", "post", "put", "patch", "delete", "head", "options"]);

const DEFAULT_BACKEND_SPEC_URL =
  "https://raw.githubusercontent.com/actos-dev/backend/main/docs/openapi.json";

/**
 * Backend OpenAPI operations intentionally not wrapped as SDK methods.
 * Keys must match "<METHOD> <path>" exactly as declared in openapi.json.
 */
const OMITTED_OPERATIONS: Readonly<Record<string, string>> = {
  "GET /communities/{name}/banner":
    "Binary image read; clients fetch bannerUrl directly (API key required for private communities).",
  "GET /communities/{name}/icon":
    "Binary image read; clients fetch iconUrl directly (API key required for private communities).",
};

interface OpenApiDocument {
  paths?: Record<string, Record<string, unknown>>;
  components?: {
    schemas?: Record<string, unknown>;
  };
}

function normalizePath(rawPath: string): string {
  const withoutQuery = rawPath.split("?")[0] ?? rawPath;
  return withoutQuery.replace(/\$\{[^}]+\}/g, "{}").replace(/\{[^}]+\}/g, "{}");
}

function canonicalize(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map(canonicalize);
  }
  if (value !== null && typeof value === "object") {
    const sorted: Record<string, unknown> = {};
    for (const key of Object.keys(value as Record<string, unknown>).sort()) {
      sorted[key] = canonicalize((value as Record<string, unknown>)[key]);
    }
    return sorted;
  }
  return value;
}

function extractOperations(spec: OpenApiDocument): Set<string> {
  const operations = new Set<string>();
  for (const [apiPath, pathItem] of Object.entries(spec.paths ?? {})) {
    if (!pathItem || typeof pathItem !== "object") continue;
    for (const method of Object.keys(pathItem)) {
      if (HTTP_METHODS.has(method.toLowerCase())) {
        operations.add(`${method.toUpperCase()} ${apiPath}`);
      }
    }
  }
  return operations;
}

function stripComments(source: string): string {
  return source.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/.*$/gm, "");
}

function scanSdkOperations(resourcesDir: string): Set<string> {
  const covered = new Set<string>();
  const requestPattern = /method:\s*"([A-Z]+)"[\s\S]{0,160}?path:\s*([`"'])([^`"']+)\2/g;

  for (const entry of fs.readdirSync(resourcesDir)) {
    if (!entry.endsWith(".ts")) continue;
    const raw = fs.readFileSync(path.join(resourcesDir, entry), "utf-8");
    const cleaned = stripComments(raw);
    for (const match of cleaned.matchAll(requestPattern)) {
      const method = match[1];
      const apiPath = match[3];
      if (method && apiPath) {
        covered.add(`${method} ${normalizePath(apiPath)}`);
      }
    }
  }

  return covered;
}

async function loadSpec(source: string): Promise<OpenApiDocument> {
  if (source.startsWith("http://") || source.startsWith("https://")) {
    const res = await fetch(source);
    if (!res.ok) {
      throw new Error(
        `Failed to fetch OpenAPI spec from ${source}: ${res.status} ${res.statusText}`,
      );
    }
    return (await res.json()) as OpenApiDocument;
  }

  const resolved = path.resolve(process.cwd(), source);
  if (!fs.existsSync(resolved)) {
    throw new Error(`OpenAPI spec file not found: ${resolved}`);
  }
  return JSON.parse(fs.readFileSync(resolved, "utf-8")) as OpenApiDocument;
}

function checkCoverage(spec: OpenApiDocument, resourcesDir: string): boolean {
  const specOps = extractOperations(spec);
  const sdkOps = scanSdkOperations(resourcesDir);

  const missing: string[] = [];
  for (const op of [...specOps].sort()) {
    const [method, apiPath] = op.split(" ");
    const normalized = `${method} ${normalizePath(apiPath ?? "")}`;
    if (!sdkOps.has(normalized) && !Object.hasOwn(OMITTED_OPERATIONS, op)) {
      missing.push(op);
    }
  }

  const staleOmissions: string[] = [];
  for (const op of Object.keys(OMITTED_OPERATIONS).sort()) {
    const [method, apiPath] = op.split(" ");
    const normalized = `${method} ${normalizePath(apiPath ?? "")}`;
    if (!specOps.has(op)) {
      staleOmissions.push(`${op} (not in openapi.json)`);
    } else if (sdkOps.has(normalized)) {
      staleOmissions.push(`${op} (now implemented in SDK)`);
    }
  }

  if (missing.length > 0 || staleOmissions.length > 0) {
    if (missing.length > 0) {
      console.error(
        "✗ Uncovered OpenAPI operations (add an SDK method or an entry in OMITTED_OPERATIONS):",
      );
      for (const op of missing) {
        console.error(`  - ${op}`);
      }
    }
    if (staleOmissions.length > 0) {
      console.error("✗ Stale entries in OMITTED_OPERATIONS:");
      for (const item of staleOmissions) {
        console.error(`  - ${item}`);
      }
    }
    return false;
  }

  console.log(
    `✓ All ${specOps.size} OpenAPI operations accounted for (${specOps.size - Object.keys(OMITTED_OPERATIONS).length} implemented, ${Object.keys(OMITTED_OPERATIONS).length} deliberately omitted).`,
  );
  return true;
}

function checkDrift(
  localSpec: OpenApiDocument,
  backendSpec: OpenApiDocument,
  backendSource: string,
): boolean {
  const localCanonical = JSON.stringify(canonicalize(localSpec));
  const backendCanonical = JSON.stringify(canonicalize(backendSpec));

  if (localCanonical === backendCanonical) {
    console.log(`✓ Local openapi.json matches backend spec (${backendSource}).`);
    return true;
  }

  const localOps = extractOperations(localSpec);
  const backendOps = extractOperations(backendSpec);
  const addedOps = [...backendOps].filter((op) => !localOps.has(op)).sort();
  const removedOps = [...localOps].filter((op) => !backendOps.has(op)).sort();

  const localSchemas = localSpec.components?.schemas ?? {};
  const backendSchemas = backendSpec.components?.schemas ?? {};
  const addedSchemas = Object.keys(backendSchemas)
    .filter((k) => !Object.hasOwn(localSchemas, k))
    .sort();
  const removedSchemas = Object.keys(localSchemas)
    .filter((k) => !Object.hasOwn(backendSchemas, k))
    .sort();
  const changedSchemas = Object.keys(backendSchemas)
    .filter(
      (k) =>
        Object.hasOwn(localSchemas, k) &&
        JSON.stringify(canonicalize(localSchemas[k])) !==
          JSON.stringify(canonicalize(backendSchemas[k])),
    )
    .sort();

  console.error(`✗ Local openapi.json differs from backend spec (${backendSource}).`);
  if (addedOps.length > 0)
    console.error(`  Added operations (${addedOps.length}): ${addedOps.join(", ")}`);
  if (removedOps.length > 0)
    console.error(`  Removed operations (${removedOps.length}): ${removedOps.join(", ")}`);
  if (addedSchemas.length > 0)
    console.error(`  Added schemas (${addedSchemas.length}): ${addedSchemas.join(", ")}`);
  if (removedSchemas.length > 0)
    console.error(`  Removed schemas (${removedSchemas.length}): ${removedSchemas.join(", ")}`);
  if (changedSchemas.length > 0)
    console.error(`  Changed schemas (${changedSchemas.length}): ${changedSchemas.join(", ")}`);
  if (
    addedOps.length === 0 &&
    removedOps.length === 0 &&
    addedSchemas.length === 0 &&
    removedSchemas.length === 0 &&
    changedSchemas.length === 0
  ) {
    console.error("  Existing operation details or top-level metadata changed.");
  }
  console.error(
    "  Refresh openapi.json from actos-dev/backend main and run `npm run generate:types`.",
  );
  return false;
}

function getArgValue(args: string[], flag: string): string | undefined {
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === flag && i + 1 < args.length) {
      return args[i + 1];
    }
    if (arg?.startsWith(`${flag}=`)) {
      return arg.slice(flag.length + 1);
    }
  }
  return undefined;
}

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  const runDrift = args.includes("--drift");
  const runCoverage = args.includes("--coverage") || !runDrift;
  const specPath = getArgValue(args, "--spec") ?? "./openapi.json";
  const backendSource =
    getArgValue(args, "--backend-source") ??
    process.env.ACTOS_BACKEND_OPENAPI_URL ??
    DEFAULT_BACKEND_SPEC_URL;
  const resourcesDir = path.resolve(process.cwd(), "src/resources");

  const localSpec = await loadSpec(specPath);
  let ok = true;

  if (runDrift) {
    const backendSpec = await loadSpec(backendSource);
    ok = checkDrift(localSpec, backendSpec, backendSource) && ok;
  }

  if (runCoverage) {
    ok = checkCoverage(localSpec, resourcesDir) && ok;
  }

  if (!ok) {
    process.exit(1);
  }
}

main().catch((err: unknown) => {
  console.error("Error checking OpenAPI spec:", err);
  process.exit(1);
});
