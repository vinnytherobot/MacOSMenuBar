import type Clutter from "gi://Clutter";
import type St from "gi://St";
import * as Main from "resource:///org/gnome/shell/ui/main.js";
import type * as PanelMenu from "resource:///org/gnome/shell/ui/panelMenu.js";
import type * as PopupMenu from "resource:///org/gnome/shell/ui/popupMenu.js";

/**
 * Typed, feature-detected access to the small number of GNOME Shell 51
 * internals the extension needs (Quick Settings indicators, date menu clock
 * and panel buttons). Every lookup is guarded so a missing field degrades
 * gracefully instead of breaking the extension.
 */
export type QuickSettingsInternals = St.Widget & {
  container: St.Bin;
  menu: PopupMenu.PopupMenu;
  _indicators: St.BoxLayout;
  _network?: St.Widget | null;
  _bluetooth?: St.Widget | null;
  _system?: St.Widget | null;
  _camera?: St.Widget | null;
  _volumeOutput?: St.Widget | null;
  _volumeInput?: St.Widget | null;
  _brightness?: St.Widget | null;
  _remoteAccess?: St.Widget | null;
  _location?: St.Widget | null;
  _thunderbolt?: St.Widget | null;
  _nightLight?: St.Widget | null;
  _darkMode?: St.Widget | null;
  _doNotDisturb?: St.Widget | null;
  _backlight?: St.Widget | null;
  _powerProfiles?: St.Widget | null;
  _rfkill?: St.Widget | null;
  _autoRotate?: St.Widget | null;
  _unsafeMode?: St.Widget | null;
  _backgroundApps?: St.Widget | null;
};

export type DateMenuInternals = St.Widget & {
  container: St.Bin;
  menu: PopupMenu.PopupMenu;
  _clockDisplay?: St.Label | null;
  _indicator?: St.Widget | null;
};

export interface ClockBoxInfo {
  dateMenu: DateMenuInternals;
  box: Clutter.Actor;
  clockDisplay: St.Label;
  indicator: St.Widget | null;
}

const PRIVACY_INDICATOR_FIELDS = ["_remoteAccess", "_camera", "_volumeInput", "_location"] as const;

const OPTIONAL_INDICATOR_FIELDS = [
  "_network",
  "_bluetooth",
  "_system",
  "_camera",
  "_volumeOutput",
  "_volumeInput",
  "_brightness",
  "_remoteAccess",
  "_location",
  "_thunderbolt",
  "_nightLight",
  "_darkMode",
  "_doNotDisturb",
  "_backlight",
  "_powerProfiles",
  "_rfkill",
  "_autoRotate",
  "_unsafeMode",
  "_backgroundApps",
] as const;

export function getQuickSettings(): QuickSettingsInternals | null {
  const quickSettings = Main.panel.statusArea.quickSettings as unknown as
    | QuickSettingsInternals
    | undefined;
  if (!quickSettings) return null;
  if (!quickSettings._indicators) return null;
  return quickSettings;
}

export function isQuickSettingsReady(quickSettings: QuickSettingsInternals): boolean {
  return Boolean(quickSettings._system && quickSettings._indicators);
}

export function getQuickSettingsOptionalIndicators(
  quickSettings: QuickSettingsInternals,
): St.Widget[] {
  const indicators: St.Widget[] = [];
  for (const field of OPTIONAL_INDICATOR_FIELDS) {
    const indicator = quickSettings[field];
    if (indicator) indicators.push(indicator);
  }
  return indicators;
}

export function getPrivacyIndicators(quickSettings: QuickSettingsInternals): Set<St.Widget> {
  const indicators = new Set<St.Widget>();
  for (const field of PRIVACY_INDICATOR_FIELDS) {
    const indicator = quickSettings[field];
    if (indicator) indicators.add(indicator);
  }
  return indicators;
}

export function getBatteryPercentageLabel(quickSettings: QuickSettingsInternals): St.Label | null {
  const system = quickSettings._system as
    | (St.Widget & { _percentageLabel?: St.Label | null })
    | null;
  return system?._percentageLabel ?? null;
}

export function getDateMenu(): DateMenuInternals | null {
  return (Main.panel.statusArea.dateMenu as unknown as DateMenuInternals | undefined) ?? null;
}

export function getClockBox(): ClockBoxInfo | null {
  const dateMenu = getDateMenu();
  if (!dateMenu) return null;

  const clockDisplay = dateMenu._clockDisplay;
  if (!clockDisplay) return null;

  const box = clockDisplay.get_parent();
  if (!box) return null;

  return {
    dateMenu,
    box,
    clockDisplay,
    indicator: dateMenu._indicator ?? null,
  };
}

export function getActivitiesButton(): PanelMenu.Button | null {
  return (Main.panel.statusArea.activities as PanelMenu.Button | undefined) ?? null;
}

export function getKeyboardIndicator(): PanelMenu.Button | null {
  return (Main.panel.statusArea.keyboard as PanelMenu.Button | undefined) ?? null;
}
