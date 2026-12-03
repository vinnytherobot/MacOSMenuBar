import GLib from "gi://GLib";

export interface DistroInfo {
  id: string;
  idLike: string[];
  name: string;
  prettyName: string;
  logoCandidates: string[];
}

/**
 * Common distribution logo icon names. These are used as a fallback when
 * /etc/os-release does not expose a usable LOGO value. Every candidate is
 * verified against the icon theme before being displayed, so incorrect
 * entries are harmless.
 */
const LOGO_BY_ID: Record<string, string> = {
  fedora: "fedora-logo-icon",
  ubuntu: "ubuntu-logo-icon",
  debian: "debian-swirl",
  arch: "archlinux-logo",
  manjaro: "manjaro-logo",
  endeavouros: "endeavouros-logo",
  opensuse: "opensuse-logo",
  "opensuse-tumbleweed": "opensuse-logo",
  "opensuse-leap": "opensuse-logo",
  suse: "opensuse-logo",
  linuxmint: "linuxmint-logo",
  mint: "linuxmint-logo",
  pop: "pop-os-logo",
  elementary: "distributor-logo-elementary",
  zorin: "zorin-os-logo",
  kali: "distributor-logo-kali",
  raspbian: "raspbian-logo",
  nixos: "nix-snowflake",
  gentoo: "distributor-logo-gentoo",
  alpine: "alpine-logo",
  rhel: "distributor-logo-rhel",
  centos: "centos-logo",
  rocky: "distributor-logo-rocky",
  almalinux: "distributor-logo-almalinux",
  clear: "distributor-logo-clear",
};

function readOsInfo(key: string): string {
  return GLib.get_os_info(key) ?? "";
}

function unique(values: string[]): string[] {
  return values.filter((value, index) => value.length > 0 && values.indexOf(value) === index);
}

export function getDistroInfo(): DistroInfo {
  const id = (readOsInfo("ID") || "linux").toLowerCase();
  const idLike = readOsInfo("ID_LIKE")
    .toLowerCase()
    .split(/\s+/)
    .filter((value) => value.length > 0);
  const name = readOsInfo("NAME") || readOsInfo("PRETTY_NAME") || "Linux";
  const prettyName = readOsInfo("PRETTY_NAME") || name;
  const osLogo = readOsInfo("LOGO");

  const logoCandidates = unique([
    osLogo,
    LOGO_BY_ID[id] ?? "",
    ...idLike.map((value) => LOGO_BY_ID[value] ?? ""),
    "start-here",
    "start-here-symbolic",
    "distributor-logo",
  ]);

  return { id, idLike, name, prettyName, logoCandidates };
}
