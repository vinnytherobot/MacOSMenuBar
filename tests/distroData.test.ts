import assert from "node:assert/strict";
import { test } from "node:test";
import { buildDistroInfo } from "../src/lib/distroData.js";

function reader(values: Record<string, string>): (key: string) => string {
  return (key) => values[key] ?? "";
}

test("buildDistroInfo falls back to Linux defaults", () => {
  const info = buildDistroInfo(() => "");
  assert.equal(info.id, "linux");
  assert.equal(info.name, "Linux");
  assert.equal(info.prettyName, "Linux");
  assert.deepEqual(info.idLike, []);
  assert.deepEqual(info.logoCandidates, ["start-here", "start-here-symbolic", "distributor-logo"]);
});

test("buildDistroInfo prioritizes LOGO and maps IDs without duplicates", () => {
  const info = buildDistroInfo(
    reader({
      ID: "Fedora",
      ID_LIKE: "rhel fedora",
      NAME: "Fedora Linux",
      PRETTY_NAME: "Fedora Linux 43 (Workstation Edition)",
      LOGO: "fedora-logo",
    }),
  );
  assert.equal(info.id, "fedora");
  assert.deepEqual(info.idLike, ["rhel", "fedora"]);
  assert.equal(info.name, "Fedora Linux");
  assert.equal(info.prettyName, "Fedora Linux 43 (Workstation Edition)");
  assert.deepEqual(info.logoCandidates, [
    "fedora-logo",
    "fedora-logo-icon",
    "distributor-logo-rhel",
    "start-here",
    "start-here-symbolic",
    "distributor-logo",
  ]);
});

test("buildDistroInfo resolves known distributions and ID_LIKE", () => {
  const ubuntu = buildDistroInfo(reader({ ID: "ubuntu", NAME: "Ubuntu" }));
  assert.equal(ubuntu.logoCandidates[0], "ubuntu-logo-icon");

  const mint = buildDistroInfo(
    reader({ ID: "linuxmint", ID_LIKE: "ubuntu debian", PRETTY_NAME: "Linux Mint 22" }),
  );
  assert.equal(mint.logoCandidates[0], "linuxmint-logo");
  assert.ok(mint.logoCandidates.includes("ubuntu-logo-icon"));
  assert.ok(mint.logoCandidates.includes("debian-swirl"));
});

test("buildDistroInfo unique filter drops duplicates in all candidate sources", () => {
  const info = buildDistroInfo(
    reader({
      ID: "arch",
      ID_LIKE: "arch",
      LOGO: "archlinux-logo",
      NAME: "Arch Linux",
    }),
  );
  assert.deepEqual(info.logoCandidates, [
    "archlinux-logo",
    "start-here",
    "start-here-symbolic",
    "distributor-logo",
  ]);
});
