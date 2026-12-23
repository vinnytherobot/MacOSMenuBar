import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const zipPath = process.argv[2];

function fail(message) {
  console.error(`Package validation failed: ${message}`);
  process.exit(1);
}

if (!zipPath) fail("usage: node scripts/validate-package.mjs <path-to-zip>");

const metadata = JSON.parse(readFileSync(join(root, "metadata.json"), "utf8"));
const domain = metadata["gettext-domain"];
const schemaFile = `${metadata["settings-schema"]}.gschema.xml`;

const required = [
  "metadata.json",
  "extension.js",
  "prefs.js",
  "stylesheet.css",
  "lib/menuBar.js",
  "lib/menus.js",
  "lib/statusArea.js",
  "lib/macClock.js",
  "lib/keyboard.js",
  "lib/appearance.js",
  "lib/clock.js",
  "lib/distro.js",
  "lib/distroData.js",
  "lib/shellInternals.js",
  "lib/signalManager.js",
  "lib/systemActions.js",
  "lib/visibility.js",
  `schemas/${schemaFile}`,
  "schemas/gschemas.compiled",
  `locale/pt_BR/LC_MESSAGES/${domain}.mo`,
];

let entries;
try {
  entries = execFileSync("unzip", ["-Z1", zipPath], { encoding: "utf8" })
    .split("\n")
    .map((entry) => entry.trim())
    .filter((entry) => entry.length > 0 && !entry.endsWith("/"));
} catch (error) {
  fail(`could not read zip archive: ${error}`);
}

for (const entry of required) {
  if (!entries.includes(entry)) fail(`missing required file: ${entry}`);
}

const forbiddenPrefixes = [
  "tests/",
  ".test-dist/",
  "build/",
  "node_modules/",
  "po/",
  "scripts/",
  "src/",
  "assets/",
];
const forbidden = entries.filter(
  (entry) =>
    entry.endsWith(".ts") ||
    entry.endsWith(".map") ||
    entry.endsWith(".po") ||
    entry.endsWith(".pot") ||
    forbiddenPrefixes.some((prefix) => entry.startsWith(prefix)) ||
    entry === "tests",
);
if (forbidden.length > 0) fail(`unexpected development files: ${forbidden.join(", ")}`);

try {
  execFileSync("unzip", ["-tqq", zipPath], { stdio: "ignore" });
} catch (error) {
  fail(`zip integrity check failed: ${error}`);
}

const packagedMetadata = JSON.parse(
  execFileSync("unzip", ["-p", zipPath, "metadata.json"], { encoding: "utf8" }),
);
if (JSON.stringify(packagedMetadata) !== JSON.stringify(metadata)) {
  fail("metadata.json inside the zip does not match the repository metadata.json");
}

const compiledSchema = execFileSync("unzip", ["-p", zipPath, "schemas/gschemas.compiled"], {
  encoding: null,
});
if (compiledSchema.length < 16) fail("schemas/gschemas.compiled looks empty");

const packagedStylesheet = execFileSync("unzip", ["-p", zipPath, "stylesheet.css"], {
  encoding: "utf8",
});
if (!/macos-menubar/.test(packagedStylesheet)) {
  fail("stylesheet.css inside the zip does not look like the extension stylesheet");
}

const packagedSchemaXml = execFileSync("unzip", ["-p", zipPath, `schemas/${schemaFile}`], {
  encoding: "utf8",
});
if (!packagedSchemaXml.includes(metadata["settings-schema"])) {
  fail(`schemas/${schemaFile} inside the zip does not define the settings schema`);
}

const compiledCatalog = execFileSync(
  "unzip",
  ["-p", zipPath, `locale/pt_BR/LC_MESSAGES/${domain}.mo`],
  { encoding: null },
);
if (compiledCatalog.length < 16 || compiledCatalog.subarray(0, 4).toString("hex") !== "de120495") {
  fail(`locale/pt_BR/LC_MESSAGES/${domain}.mo looks invalid`);
}

console.log(`Package validation passed: ${zipPath} (${entries.length} files)`);
