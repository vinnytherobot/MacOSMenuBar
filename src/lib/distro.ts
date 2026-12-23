import GLib from "gi://GLib";
import { buildDistroInfo, type DistroInfo } from "./distroData.js";

export type { DistroInfo } from "./distroData.js";

function readOsInfo(key: string): string {
  return GLib.get_os_info(key) ?? "";
}

export function getDistroInfo(): DistroInfo {
  return buildDistroInfo(readOsInfo);
}
