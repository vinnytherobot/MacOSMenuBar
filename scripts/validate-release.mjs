import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { join } from "node:path";

const root = fileURLToPath(new URL("..", import.meta.url));
const packageJson = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));
const metadata = JSON.parse(readFileSync(join(root, "metadata.json"), "utf8"));

function fail(message) {
  console.error(`Release validation failed: ${message}`);
  process.exit(1);
}

const semver = /^(\d+)\.(\d+)\.(\d+)(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$/;
const match = semver.exec(packageJson.version);
if (!match) fail(`package.json version "${packageJson.version}" is not valid SemVer`);

const expectedMetadataVersion = Number.parseInt(match[1], 10);
if (!Number.isInteger(metadata.version)) {
  fail(`metadata.json version "${metadata.version}" must be an integer`);
}
if (metadata.version !== expectedMetadataVersion) {
  fail(
    `metadata.json version (${metadata.version}) must equal the major version of package.json (${packageJson.version} -> ${expectedMetadataVersion})`,
  );
}
if (typeof metadata.uuid !== "string" || metadata.uuid.length === 0) {
  fail("metadata.json must define a non-empty uuid");
}
if (typeof metadata["settings-schema"] !== "string" || metadata["settings-schema"].length === 0) {
  fail("metadata.json must define settings-schema");
}
if (typeof metadata["gettext-domain"] !== "string" || metadata["gettext-domain"].length === 0) {
  fail("metadata.json must define gettext-domain");
}
if (!Array.isArray(metadata["shell-version"]) || !metadata["shell-version"].includes("51")) {
  fail("metadata.json shell-version must include 51");
}

const schemaFile = join(root, "schemas", `${metadata["settings-schema"]}.gschema.xml`);
if (!existsSync(schemaFile)) fail(`missing schema file ${schemaFile}`);

const tag = process.argv[2];
if (tag !== undefined) {
  const expectedTag = `v${packageJson.version}`;
  if (tag !== expectedTag) {
    fail(`release tag "${tag}" does not match package.json version tag "${expectedTag}"`);
  }
}

console.log(
  `Version validation passed: package ${packageJson.version}, metadata ${metadata.version}, schema ${metadata["settings-schema"]}`,
);
