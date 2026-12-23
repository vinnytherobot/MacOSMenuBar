import Atk from "gi://Atk";
import Clutter from "gi://Clutter";
import type Gio from "gi://Gio";
import GLib from "gi://GLib";
import St from "gi://St";
import * as Main from "resource:///org/gnome/shell/ui/main.js";
import * as PanelMenu from "resource:///org/gnome/shell/ui/panelMenu.js";
import { parseHexColor } from "./appearance.js";
import {
  getActivitiesButton,
  getBatteryPercentageLabel,
  getKeyboardIndicator,
  getPrivacyIndicators,
  getQuickSettings,
  isQuickSettingsReady,
  type QuickSettingsInternals,
} from "./shellInternals.js";
import { SignalManager } from "./signalManager.js";
import { VisibilityGuard } from "./visibility.js";

type CairoContext = ReturnType<InstanceType<typeof St.DrawingArea>["get_context"]>;

export interface StatusAreaOptions {
  settings: Gio.Settings;
  gettext: (text: string) => string;
  getTextColor: () => string;
  getIconSize: () => number;
  onReady?: () => void;
}

const MAX_RETRIES = 20;
const RETRY_DELAY_MS = 250;
const QUICK_SETTINGS_REOPEN_GUARD_US = 250_000;

/**
 * Owns the macOS-style right side of the GNOME panel: rearranged status
 * indicators, Control Center icon, Search and the Activities button guard.
 */
export class MacStatusArea {
  private _options: StatusAreaOptions;
  private _signals = new SignalManager();
  private _settings: Gio.Settings;
  private _gettext: (text: string) => string;
  private _getTextColor: () => string;
  private _getIconSize: () => number;

  private _retrySourceId: number | null = null;
  private _retries = 0;
  private _quickSettings: QuickSettingsInternals | null = null;
  private _quickSettingsAccessibleName = "";
  private _quickSettingsClosedAtUs = 0;
  private _indicatorGuards: VisibilityGuard[] = [];
  private _networkIndicator: St.Widget | null = null;
  private _systemIndicator: St.Widget | null = null;
  private _networkOriginalIndex = -1;
  private _systemOriginalIndex = -1;
  private _networkReactive = false;
  private _systemReactive = false;
  private _iconSizeRestore = new Map<St.Icon, number>();
  private _keyboardGuard: VisibilityGuard | null = null;
  private _activitiesGuard: VisibilityGuard | null = null;
  private _controlCenterArea: St.DrawingArea | null = null;
  private _batteryButton: PanelMenu.Button | null = null;
  private _wifiButton: PanelMenu.Button | null = null;
  private _searchButton: PanelMenu.Button | null = null;
  private _searchIcon: St.Icon | null = null;
  private _batteryLabel: St.Label | null = null;

  constructor(options: StatusAreaOptions) {
    this._options = options;
    this._settings = options.settings;
    this._gettext = options.gettext;
    this._getTextColor = options.getTextColor;
    this._getIconSize = options.getIconSize;
  }

  enable(): void {
    this._setupActivities();
    this._signals.connect(this._settings, "changed::hide-activities", () =>
      this._applyActivitiesVisibility(),
    );
    this._setupQuickSettings();
  }

  refreshAppearance(): void {
    this._applyIndicatorSizes();
    if (this._controlCenterArea) {
      const iconSize = this._getIconSize();
      this._controlCenterArea.width = iconSize + 2;
      this._controlCenterArea.height = iconSize;
      this._controlCenterArea.queue_repaint();
    }
  }

  destroy(): void {
    if (this._retrySourceId !== null) {
      GLib.source_remove(this._retrySourceId);
      this._retrySourceId = null;
    }
    this._signals.disconnectAll();

    if (this._activitiesGuard) {
      this._activitiesGuard.restore();
      this._activitiesGuard = null;
    }

    if (this._keyboardGuard) {
      this._keyboardGuard.restore();
      this._keyboardGuard = null;
    }

    const quickSettings = this._quickSettings;
    if (quickSettings) {
      if (quickSettings.menu.isOpen) quickSettings.menu.close();

      if (this._controlCenterArea) {
        this._controlCenterArea.get_parent()?.remove_child(this._controlCenterArea);
        this._controlCenterArea.destroy();
        this._controlCenterArea = null;
      }

      const movedIndicators: {
        actor: St.Widget;
        index: number;
        reactive: boolean;
      }[] = [];
      if (this._networkIndicator) {
        movedIndicators.push({
          actor: this._networkIndicator,
          index: this._networkOriginalIndex,
          reactive: this._networkReactive,
        });
      }
      if (this._systemIndicator) {
        movedIndicators.push({
          actor: this._systemIndicator,
          index: this._systemOriginalIndex,
          reactive: this._systemReactive,
        });
      }
      movedIndicators.sort((a, b) => a.index - b.index);
      for (const { actor, index, reactive } of movedIndicators) {
        actor.get_parent()?.remove_child(actor);
        const childCount = quickSettings._indicators.get_children().length;
        const restoreIndex = index >= 0 ? Math.min(index, childCount) : childCount;
        quickSettings._indicators.insert_child_at_index(actor, restoreIndex);
        actor.reactive = reactive;
      }

      for (const guard of this._indicatorGuards) guard.restore();
      this._indicatorGuards = [];

      quickSettings.remove_style_class_name("macos-menubar-button");
      quickSettings.remove_style_class_name("macos-menubar-status-button");
      quickSettings.remove_style_class_name("macos-menubar-control-center-button");
      quickSettings.remove_style_pseudo_class("checked");
      quickSettings.accessible_name = this._quickSettingsAccessibleName;
      this._quickSettings = null;
    }

    for (const button of [this._batteryButton, this._wifiButton, this._searchButton]) {
      button?.destroy();
    }
    this._batteryButton = null;
    this._wifiButton = null;
    this._searchButton = null;
    this._searchIcon = null;
    this._batteryLabel = null;

    for (const [icon, originalSize] of this._iconSizeRestore) {
      icon.icon_size = originalSize;
    }
    this._iconSizeRestore.clear();

    this._networkIndicator = null;
    this._systemIndicator = null;
    this._networkOriginalIndex = -1;
    this._systemOriginalIndex = -1;
    this._networkReactive = false;
    this._systemReactive = false;
    this._quickSettingsAccessibleName = "";
    this._quickSettingsClosedAtUs = 0;
    this._retries = 0;
  }

  private _setupActivities(): void {
    if (!this._activitiesGuard) {
      const activities = getActivitiesButton();
      if (activities) {
        this._activitiesGuard = new VisibilityGuard(activities.container);
      }
    }
    this._applyActivitiesVisibility();
  }

  private _applyActivitiesVisibility(): void {
    if (!this._activitiesGuard) return;
    if (this._settings.get_boolean("hide-activities")) {
      this._activitiesGuard.hide();
    } else {
      this._activitiesGuard.show();
    }
  }

  private _setupQuickSettings(): void {
    if (this._quickSettings) return;

    const quickSettings = getQuickSettings();
    if (!quickSettings || !isQuickSettingsReady(quickSettings)) {
      this._retryQuickSettings();
      return;
    }

    this._quickSettings = quickSettings;
    this._retries = 0;
    this._quickSettingsAccessibleName = quickSettings.accessible_name ?? "";

    const indicatorOrder = quickSettings._indicators.get_children();
    this._networkIndicator = quickSettings._network ?? null;
    this._systemIndicator = quickSettings._system ?? null;
    this._networkOriginalIndex = this._networkIndicator
      ? indicatorOrder.indexOf(this._networkIndicator)
      : -1;
    this._systemOriginalIndex = this._systemIndicator
      ? indicatorOrder.indexOf(this._systemIndicator)
      : -1;

    const privacyIndicators = getPrivacyIndicators(quickSettings);
    for (const child of indicatorOrder) {
      if (child === this._networkIndicator || child === this._systemIndicator) continue;
      if (privacyIndicators.has(child as St.Widget)) continue;

      const guard = new VisibilityGuard(child);
      guard.hide();
      this._indicatorGuards.push(guard);
    }

    const keyboardIndicator = getKeyboardIndicator();
    if (keyboardIndicator) {
      this._keyboardGuard = new VisibilityGuard(keyboardIndicator.container);
      this._keyboardGuard.hide();
    }

    if (this._networkIndicator) {
      this._networkReactive = this._networkIndicator.reactive;
      this._networkIndicator.reactive = false;
      this._networkIndicator.get_parent()?.remove_child(this._networkIndicator);
    }

    if (this._systemIndicator) {
      this._systemReactive = this._systemIndicator.reactive;
      this._systemIndicator.reactive = false;
      this._systemIndicator.get_parent()?.remove_child(this._systemIndicator);
    }

    this._controlCenterArea = this._createControlCenterIcon();
    quickSettings._indicators.add_child(this._controlCenterArea);

    quickSettings.add_style_class_name("macos-menubar-button");
    quickSettings.add_style_class_name("macos-menubar-status-button");
    quickSettings.add_style_class_name("macos-menubar-control-center-button");
    quickSettings.accessible_name = this._gettext("Control Center");
    this._quickSettingsClosedAtUs = 0;

    this._signals.connect(quickSettings.menu, "open-state-changed", (_menu, open) => {
      if (open) {
        quickSettings.add_style_pseudo_class("checked");
        quickSettings.accessible_name = this._gettext("Control Center (open)");
      } else {
        quickSettings.remove_style_pseudo_class("checked");
        quickSettings.accessible_name = this._gettext("Control Center");
        this._quickSettingsClosedAtUs = GLib.get_monotonic_time();
      }
    });
    this._signals.connect(quickSettings, "button-press-event", () => {
      if (quickSettings.menu.isOpen) {
        quickSettings.menu.close();
        return Clutter.EVENT_STOP;
      }
      return Clutter.EVENT_PROPAGATE;
    });

    const quickContainer = quickSettings.container;
    const containerParent = quickContainer.get_parent();
    const quickIndex = containerParent
      ? Math.max(0, containerParent.get_children().indexOf(quickContainer))
      : 0;
    let position = quickIndex;

    if (this._systemIndicator) {
      this._batteryButton = this._createStatusButton(
        this._gettext("Battery"),
        this._systemIndicator,
        () => this._toggleQuickSettings(),
      );
      Main.panel.addToStatusArea("macos-menu-bar-battery", this._batteryButton, position, "right");
      position++;

      this._batteryLabel = getBatteryPercentageLabel(quickSettings);
      if (this._batteryLabel) {
        this._signals.connect(this._batteryLabel, "notify::text", () =>
          this._updateBatteryAccessibleName(),
        );
        this._signals.connect(this._batteryLabel, "notify::visible", () =>
          this._updateBatteryAccessibleName(),
        );
      }
      this._updateBatteryAccessibleName();
    }

    if (this._networkIndicator) {
      this._wifiButton = this._createStatusButton(
        this._gettext("Wi-Fi"),
        this._networkIndicator,
        () => this._toggleQuickSettings(),
      );
      Main.panel.addToStatusArea("macos-menu-bar-wifi", this._wifiButton, position, "right");
      position++;
    }

    const searchIcon = new St.Icon({
      icon_name: "system-search-symbolic",
      style_class: "system-status-icon",
      icon_size: this._getIconSize(),
      y_align: Clutter.ActorAlign.CENTER,
    });
    this._searchIcon = searchIcon;
    this._searchButton = this._createStatusButton(this._gettext("Search"), searchIcon, () =>
      this._toggleSearch(),
    );
    this._searchButton.add_style_class_name("macos-menubar-search-button");
    Main.panel.addToStatusArea("macos-menu-bar-search", this._searchButton, position, "right");
    this._applyIndicatorSizes();

    this._signals.connect(Main.overview, "showing", () => this._syncSearchState());
    this._signals.connect(Main.overview, "hiding", () => this._syncSearchState());
    this._syncSearchState();

    this._options.onReady?.();
  }

  private _retryQuickSettings(): void {
    if (this._retrySourceId !== null) return;
    if (this._retries >= MAX_RETRIES) return;

    this._retries++;
    this._retrySourceId = GLib.timeout_add(GLib.PRIORITY_DEFAULT, RETRY_DELAY_MS, () => {
      this._retrySourceId = null;
      this._setupQuickSettings();
      return GLib.SOURCE_REMOVE;
    });
  }

  private _createStatusButton(
    name: string,
    child: St.Widget,
    onClick: () => void,
  ): PanelMenu.Button {
    const button = new PanelMenu.Button(0.0, name, true);
    button.add_style_class_name("macos-menubar-button");
    button.add_style_class_name("macos-menubar-status-button");
    button.add_child(child);
    button.accessible_name = name;
    button.accessible_role = Atk.Role.PUSH_BUTTON;

    const gesture = new Clutter.ClickGesture();
    gesture.set_recognize_on_press(true);
    this._signals.connect(gesture, "recognize", () => onClick());
    button.add_action(gesture);

    return button;
  }

  private _applyIndicatorSizes(): void {
    const size = Math.max(12, this._getIconSize());
    if (this._searchIcon) this._searchIcon.icon_size = size;
    if (this._systemIndicator) this._setIconSizeRecursively(this._systemIndicator, size);
    if (this._networkIndicator) this._setIconSizeRecursively(this._networkIndicator, size);
  }

  private _setIconSizeRecursively(actor: Clutter.Actor, size: number): void {
    if (actor instanceof St.Icon) {
      if (!this._iconSizeRestore.has(actor)) {
        this._iconSizeRestore.set(actor, actor.icon_size);
      }
      actor.icon_size = size;
    }
    for (const child of actor.get_children()) {
      this._setIconSizeRecursively(child, size);
    }
  }

  private _updateBatteryAccessibleName(): void {
    if (!this._batteryButton) return;
    const label = this._batteryLabel;
    const text = label?.visible && label.text.trim().length > 0 ? label.text.trim() : "";
    this._batteryButton.accessible_name = text
      ? `${this._gettext("Battery")} ${text}`
      : this._gettext("Battery");
  }

  private _toggleQuickSettings(): void {
    const quickSettings = this._quickSettings;
    if (!quickSettings) return;

    if (quickSettings.menu.isOpen) {
      quickSettings.menu.close();
      return;
    }

    // PopupMenuManager closes the menu on press before our click handler runs;
    // avoid immediately re-opening it on that same click.
    if (
      GLib.get_monotonic_time() - this._quickSettingsClosedAtUs <
      QUICK_SETTINGS_REOPEN_GUARD_US
    ) {
      return;
    }

    quickSettings.menu.open();
  }

  private _toggleSearch(): void {
    Main.panel.closeQuickSettings();
    if (Main.overview.visible) Main.overview.hide();
    else Main.overview.focusSearch();
  }

  private _syncSearchState(): void {
    if (!this._searchButton) return;

    if (Main.overview.visible) {
      this._searchButton.add_style_pseudo_class("checked");
      this._searchButton.accessible_name = this._gettext("Search (active)");
    } else {
      this._searchButton.remove_style_pseudo_class("checked");
      this._searchButton.accessible_name = this._gettext("Search");
    }
  }

  private _createControlCenterIcon(): St.DrawingArea {
    const iconSize = Math.max(12, this._getIconSize());
    const area = new St.DrawingArea({
      style_class: "macos-menubar-control-center-icon",
      width: iconSize + 2,
      height: iconSize,
      y_align: Clutter.ActorAlign.CENTER,
    });

    this._signals.connect(area, "repaint", () => {
      const cr = area.get_context();
      const [surfaceWidth, surfaceHeight] = area.get_surface_size();
      const scaleX = surfaceWidth > 0 ? surfaceWidth / 18 : 1;
      const scaleY = surfaceHeight > 0 ? surfaceHeight / 16 : 1;
      const rgb = parseHexColor(this._getTextColor()) ?? [255, 255, 255];
      const [r, g, b] = rgb.map((channel) => channel / 255);

      cr.save();
      cr.scale(scaleX, scaleY);
      cr.setSourceRGBA(r, g, b, 0.92);
      cr.setLineWidth(1.2);

      // Top toggle pill (knob on left)
      this._roundedRect(cr, 1.5, 1.5, 15, 5.5, 2.75);
      cr.stroke();
      cr.arc(4.25, 4.25, 2.0, 0, Math.PI * 2);
      cr.fill();

      // Bottom toggle pill (knob on right)
      this._roundedRect(cr, 1.5, 9.0, 15, 5.5, 2.75);
      cr.stroke();
      cr.arc(13.75, 11.75, 2.0, 0, Math.PI * 2);
      cr.fill();

      cr.restore();
    });

    return area;
  }

  private _roundedRect(
    cr: CairoContext,
    x: number,
    y: number,
    width: number,
    height: number,
    radius: number,
  ): void {
    const r = Math.min(radius, width / 2, height / 2);
    cr.newSubPath();
    cr.arc(x + width - r, y + r, r, -Math.PI / 2, 0);
    cr.arc(x + width - r, y + height - r, r, 0, Math.PI / 2);
    cr.arc(x + r, y + height - r, r, Math.PI / 2, Math.PI);
    cr.arc(x + r, y + r, r, Math.PI, (3 * Math.PI) / 2);
    cr.closePath();
  }
}
