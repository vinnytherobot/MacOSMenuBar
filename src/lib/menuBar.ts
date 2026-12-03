import Clutter from "gi://Clutter";
import Gio from "gi://Gio";
import GLib from "gi://GLib";
import type Meta from "gi://Meta";
import Shell from "gi://Shell";
import St from "gi://St";
import * as Main from "resource:///org/gnome/shell/ui/main.js";
import * as PanelMenu from "resource:///org/gnome/shell/ui/panelMenu.js";
import * as PopupMenu from "resource:///org/gnome/shell/ui/popupMenu.js";
import { type DistroInfo, getDistroInfo } from "./distro.js";
import { KeyboardInjector } from "./keyboard.js";
import { SignalManager } from "./signalManager.js";
import {
  lockScreen,
  logOut,
  openExtensions,
  openHelp,
  openKeyboardShortcuts,
  openSettings,
  powerOff,
  restart,
} from "./systemActions.js";

type MenuId = "app" | "file" | "edit" | "view" | "window" | "help";
type PanelButton = PanelMenu.Button;
type QuickSettingsArea = NonNullable<(typeof Main.panel.statusArea)["quickSettings"]>;
type DateMenuArea = NonNullable<(typeof Main.panel.statusArea)["dateMenu"]>;
type CairoContext = ReturnType<InstanceType<typeof St.DrawingArea>["get_context"]>;

interface MenuEntry {
  id: MenuId;
  role: string;
  settingsKey: string | null;
  button: PanelButton;
  menu: PopupMenu.PopupMenu;
  label: InstanceType<typeof St.Label> | null;
  signals: SignalManager;
}

interface MenuDefinition {
  id: MenuId;
  label: string;
  role: string;
  settingsKey: string | null;
}

const MENU_DEFINITIONS: MenuDefinition[] = [
  { id: "app", label: "", role: "macos-menu-bar-app", settingsKey: null },
  { id: "file", label: "File", role: "macos-menu-bar-file", settingsKey: "show-file-menu" },
  { id: "edit", label: "Edit", role: "macos-menu-bar-edit", settingsKey: "show-edit-menu" },
  { id: "view", label: "View", role: "macos-menu-bar-view", settingsKey: "show-view-menu" },
  { id: "window", label: "Window", role: "macos-menu-bar-window", settingsKey: "show-window-menu" },
  { id: "help", label: "Help", role: "macos-menu-bar-help", settingsKey: "show-help-menu" },
];

const PANEL_STYLE_CLASS = "macos-menubar-panel";
const PANEL_DARK_CLASS = "macos-menubar-dark";
const PANEL_LIGHT_CLASS = "macos-menubar-light";
const APP_ICON_SIZE = 16;
const DEFAULT_BACKGROUND = "#1c1c1e";
const LIGHT_TEXT = "#f5f5f7";
const DARK_TEXT = "#1d1d1f";

function relativeLuminance(r: number, g: number, b: number): number {
  const channel = (value: number): number => {
    const normalized = value / 255;
    return normalized <= 0.03928 ? normalized / 12.92 : ((normalized + 0.055) / 1.055) ** 2.4;
  };

  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
}

function parseHexColor(value: string): [number, number, number] {
  const hex = value.trim().replace(/^#/, "");
  if (hex.length === 3) {
    const r = Number.parseInt(hex[0] + hex[0], 16);
    const g = Number.parseInt(hex[1] + hex[1], 16);
    const b = Number.parseInt(hex[2] + hex[2], 16);
    if (!Number.isNaN(r) && !Number.isNaN(g) && !Number.isNaN(b)) return [r, g, b];
  } else if (hex.length === 6) {
    const r = Number.parseInt(hex.slice(0, 2), 16);
    const g = Number.parseInt(hex.slice(2, 4), 16);
    const b = Number.parseInt(hex.slice(4, 6), 16);
    if (!Number.isNaN(r) && !Number.isNaN(g) && !Number.isNaN(b)) return [r, g, b];
  }
  return parseHexColor(DEFAULT_BACKGROUND);
}

/**
 * Builds the macOS-style menu bar in the left section of the GNOME top panel.
 *
 * The bar consists of a distribution logo + focused application name button,
 * followed by File, Edit, View, Window and Help buttons. Each button owns its
 * popup menu; menu contents are rebuilt whenever the focused application
 * changes so they always operate on the current window.
 */
export class MenuBar {
  private _settings: Gio.Settings | null = null;
  private _signals = new SignalManager();
  private _entries = new Map<MenuId, MenuEntry>();
  private _appButton: PanelButton | null = null;
  private _appLabel: InstanceType<typeof St.Label> | null = null;
  private _appIcon: InstanceType<typeof St.Icon> | null = null;
  private _distro: DistroInfo | null = null;
  private _iconTheme: InstanceType<typeof St.IconTheme> | null = null;
  private _keyboard: KeyboardInjector | null = null;
  private _refreshSourceId: number | null = null;
  private _panelOriginalStyle: string | null = null;
  private _activities: PanelButton | null = null;
  private _activitiesWasVisible = true;
  private _textColor = LIGHT_TEXT;
  private _panelStyleMarker = "";
  private _panelStyleGuardSourceId: number | null = null;
  private _quickSettings: QuickSettingsArea | null = null;
  private _quickSettingsAccessibleName = "";
  private _quickSettingsClosedAtUs = 0;
  private _quickSettingsIndicatorOrder: Clutter.Actor[] = [];
  private _quickSettingsHiddenVisibility = new Map<Clutter.Actor, boolean>();
  private _statusSignals = new SignalManager();
  private _keyboardIndicator: PanelButton | null = null;
  private _keyboardIndicatorWasVisible = true;
  private _networkIndicator: St.Widget | null = null;
  private _systemIndicator: St.Widget | null = null;
  private _networkIndicatorReactive = false;
  private _systemIndicatorReactive = false;
  private _controlCenterArea: InstanceType<typeof St.DrawingArea> | null = null;
  private _batteryButton: PanelButton | null = null;
  private _wifiButton: PanelButton | null = null;
  private _searchButton: PanelButton | null = null;
  private _dateMenu: DateMenuArea | null = null;
  private _dateMenuChildren: Clutter.Actor[] = [];
  private _dateMenuOriginalParent: Clutter.Actor | null = null;
  private _dateMenuOriginalIndex = -1;
  private _clockLabel: InstanceType<typeof St.Label> | null = null;
  private _clockSourceId: number | null = null;
  private _desktopSettings: Gio.Settings | null = null;
  private _statusAreaRetries = 0;
  private _statusAreaTimerId: number | null = null;

  enable(settings: Gio.Settings): void {
    this._settings = settings;
    this._distro = getDistroInfo();
    this._iconTheme = St.IconTheme.new();
    this._keyboard = new KeyboardInjector();
    this._keyboard.start();

    this._panelOriginalStyle = Main.panel.get_style();
    Main.panel.add_style_class_name(PANEL_STYLE_CLASS);
    this._applyPanelStyle();
    this._signals.connect(Main.panel, "style-changed", () => this._schedulePanelStyleGuard());

    this._createButtons();
    this._applyVisibility();
    this._applyActivitiesVisibility();
    this._applyIcon();
    this._setupMacStatusArea();
    this._applyLabelStyle();
    this._controlCenterArea?.queue_repaint();

    const tracker = Shell.WindowTracker.get_default();
    this._signals.connect(tracker, "notify::focus-app", () => this._scheduleRefresh());

    const appSystem = Shell.AppSystem.get_default();
    this._signals.connect(appSystem, "app-state-changed", () => this._scheduleRefresh());

    this._signals.connect(settings, "changed::show-distro-icon", () => this._applyVisibility());
    this._signals.connect(settings, "changed::show-app-name", () => this._applyVisibility());
    this._signals.connect(settings, "changed::hide-activities", () =>
      this._applyActivitiesVisibility(),
    );
    this._signals.connect(settings, "changed::distro-icon-mode", () => this._applyIcon());
    this._signals.connect(settings, "changed::distro-icon-custom-path", () => this._applyIcon());
    this._signals.connect(settings, "changed::distro-icon-override", () => this._applyIcon());
    this._signals.connect(settings, "changed::menu-bar-background-color", () =>
      this._applyPanelStyle(),
    );
    this._signals.connect(settings, "changed::menu-bar-opacity", () => this._applyPanelStyle());
    this._signals.connect(settings, "changed::menu-bar-font-size", () => this._applyLabelStyle());

    for (const definition of MENU_DEFINITIONS) {
      if (!definition.settingsKey) continue;
      this._signals.connect(settings, `changed::${definition.settingsKey}`, () =>
        this._applyVisibility(),
      );
    }

    this._refreshNow();
  }

  disable(): void {
    this._signals.disconnectAll();

    if (this._refreshSourceId !== null) {
      GLib.source_remove(this._refreshSourceId);
      this._refreshSourceId = null;
    }

    if (this._panelStyleGuardSourceId !== null) {
      GLib.source_remove(this._panelStyleGuardSourceId);
      this._panelStyleGuardSourceId = null;
    }

    if (this._statusAreaTimerId !== null) {
      GLib.source_remove(this._statusAreaTimerId);
      this._statusAreaTimerId = null;
    }

    this._teardownMacStatusArea();

    if (this._keyboard) {
      this._keyboard.stop();
      this._keyboard = null;
    }

    for (const entry of this._entries.values()) {
      entry.signals.disconnectAll();
      entry.button.destroy();
    }
    this._entries.clear();

    this._appButton = null;
    this._appLabel = null;
    this._appIcon = null;
    this._distro = null;
    this._iconTheme = null;

    if (this._activities) {
      this._activities.container.visible = this._activitiesWasVisible;
      this._activities = null;
    }

    Main.panel.remove_style_class_name(PANEL_STYLE_CLASS);
    Main.panel.remove_style_class_name(PANEL_DARK_CLASS);
    Main.panel.remove_style_class_name(PANEL_LIGHT_CLASS);
    Main.panel.set_style(this._panelOriginalStyle);
    this._panelOriginalStyle = null;
    this._textColor = LIGHT_TEXT;
    this._panelStyleMarker = "";
    this._settings = null;
  }

  private _createButtons(): void {
    let position = 1;

    for (const definition of MENU_DEFINITIONS) {
      if (definition.id === "app") {
        this._appButton = this._createAppButton();
        Main.panel.addToStatusArea(definition.role, this._appButton, position++, "left");
        this._entries.set(definition.id, {
          id: definition.id,
          role: definition.role,
          settingsKey: definition.settingsKey,
          button: this._appButton,
          menu: this._appButton.menu as PopupMenu.PopupMenu,
          label: null,
          signals: new SignalManager(),
        });
        continue;
      }

      const button = new PanelMenu.Button(0.0, definition.label);
      button.add_style_class_name("macos-menubar-button");

      const label = new St.Label({
        text: definition.label,
        style_class: "macos-menubar-label",
        y_align: Clutter.ActorAlign.CENTER,
      });
      button.add_child(label);

      const menu = button.menu as PopupMenu.PopupMenu;
      menu.actor.add_style_class_name("macos-menubar-menu");

      Main.panel.addToStatusArea(definition.role, button, position++, "left");

      this._entries.set(definition.id, {
        id: definition.id,
        role: definition.role,
        settingsKey: definition.settingsKey,
        button,
        menu,
        label,
        signals: new SignalManager(),
      });
    }

    for (const entry of this._entries.values()) {
      this._signals.connect(entry.menu, "open-state-changed", (_menu, open) => {
        if (open) this._rebuildMenu(entry);
      });
    }
  }

  private _createAppButton(): PanelButton {
    const button = new PanelMenu.Button(0.0, "Application menu");
    button.add_style_class_name("macos-menubar-button");
    button.add_style_class_name("macos-menubar-app-button");

    const box = new St.BoxLayout({
      style_class: "macos-menubar-app",
      y_align: Clutter.ActorAlign.CENTER,
    });

    this._appIcon = new St.Icon({
      style_class: "macos-menubar-app-icon",
      icon_size: APP_ICON_SIZE,
      fallback_icon_name: "start-here-symbolic",
      y_align: Clutter.ActorAlign.CENTER,
    });
    box.add_child(this._appIcon);

    this._appLabel = new St.Label({
      style_class: "macos-menubar-app-label",
      text: "Desktop",
      y_align: Clutter.ActorAlign.CENTER,
    });
    box.add_child(this._appLabel);

    button.add_child(box);
    (button.menu as PopupMenu.PopupMenu).actor.add_style_class_name("macos-menubar-menu");
    return button;
  }

  private _applyPanelStyle(): void {
    if (!this._settings) return;

    const color = this._settings.get_string("menu-bar-background-color");
    const opacity = Math.min(100, Math.max(0, this._settings.get_int("menu-bar-opacity"))) / 100;
    const [r, g, b] = parseHexColor(color);

    this._textColor = relativeLuminance(r, g, b) > 0.5 ? DARK_TEXT : LIGHT_TEXT;
    Main.panel.remove_style_class_name(PANEL_DARK_CLASS);
    Main.panel.remove_style_class_name(PANEL_LIGHT_CLASS);
    Main.panel.add_style_class_name(
      this._textColor === DARK_TEXT ? PANEL_LIGHT_CLASS : PANEL_DARK_CLASS,
    );

    this._panelStyleMarker = `background-color: rgba(${r}, ${g}, ${b}, ${opacity.toFixed(2)})`;
    Main.panel.set_style(
      `${this._panelStyleMarker} !important; background-image: none !important; box-shadow: none !important; color: ${this._textColor} !important;`,
    );

    this._applyLabelStyle();
    this._controlCenterArea?.queue_repaint();
  }

  private _schedulePanelStyleGuard(): void {
    if (!this._settings || this._panelStyleGuardSourceId !== null) return;

    this._panelStyleGuardSourceId = GLib.idle_add(GLib.PRIORITY_DEFAULT_IDLE, () => {
      this._panelStyleGuardSourceId = null;
      if (!this._settings || this._panelStyleMarker.length === 0) return GLib.SOURCE_REMOVE;

      const style = Main.panel.get_style() ?? "";
      if (!style.includes(this._panelStyleMarker)) this._applyPanelStyle();

      return GLib.SOURCE_REMOVE;
    });
  }

  private _setupMacStatusArea(): void {
    if (this._quickSettings) return;

    const quickSettings = Main.panel.statusArea.quickSettings ?? null;
    if (!quickSettings) {
      this._retryMacStatusArea();
      return;
    }

    if (!quickSettings._system && this._statusAreaRetries < 20) {
      this._retryMacStatusArea();
      return;
    }

    this._quickSettings = quickSettings;
    this._statusAreaRetries = 0;
    this._quickSettingsAccessibleName = quickSettings.accessible_name ?? "System";

    const indicators = quickSettings._indicators;
    this._quickSettingsIndicatorOrder = indicators.get_children();
    this._networkIndicator = quickSettings._network ?? null;
    this._systemIndicator = quickSettings._system ?? null;

    for (const child of this._quickSettingsIndicatorOrder) {
      if (child === this._networkIndicator || child === this._systemIndicator) continue;
      if (this._isPrivacyIndicator(child)) continue;
      this._quickSettingsHiddenVisibility.set(child, child.visible);
      child.visible = false;
      this._statusSignals.connect(child, "notify::visible", () => {
        if (child.visible) child.visible = false;
      });
    }

    const keyboardIndicator = Main.panel.statusArea.keyboard as PanelButton | undefined;
    if (keyboardIndicator) {
      this._keyboardIndicator = keyboardIndicator;
      this._keyboardIndicatorWasVisible = keyboardIndicator.container.visible;
      keyboardIndicator.container.visible = false;
      this._statusSignals.connect(keyboardIndicator.container, "notify::visible", () => {
        if (keyboardIndicator.container.visible) keyboardIndicator.container.visible = false;
      });
    }

    if (this._networkIndicator) {
      this._networkIndicatorReactive = this._networkIndicator.reactive;
      this._networkIndicator.reactive = false;
      this._networkIndicator.get_parent()?.remove_child(this._networkIndicator);
    }

    if (this._systemIndicator) {
      this._systemIndicatorReactive = this._systemIndicator.reactive;
      this._systemIndicator.reactive = false;
      this._systemIndicator.get_parent()?.remove_child(this._systemIndicator);
    }

    this._controlCenterArea = this._createControlCenterIcon();
    indicators.add_child(this._controlCenterArea);

    quickSettings.add_style_class_name("macos-menubar-button");
    quickSettings.add_style_class_name("macos-menubar-status-button");
    quickSettings.add_style_class_name("macos-menubar-control-center-button");
    quickSettings.accessible_name = "Control Center";
    this._quickSettingsClosedAtUs = 0;

    this._statusSignals.connect(quickSettings.menu, "open-state-changed", (_menu, open) => {
      if (!open) this._quickSettingsClosedAtUs = GLib.get_monotonic_time();
    });
    this._statusSignals.connect(quickSettings, "button-press-event", () => {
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
      this._batteryButton = this._createStatusButton("Battery", this._systemIndicator, () =>
        this._toggleQuickSettings(),
      );
      Main.panel.addToStatusArea("macos-menu-bar-battery", this._batteryButton, position, "right");
      position++;
    }

    if (this._networkIndicator) {
      this._wifiButton = this._createStatusButton("Wi-Fi", this._networkIndicator, () =>
        this._toggleQuickSettings(),
      );
      Main.panel.addToStatusArea("macos-menu-bar-wifi", this._wifiButton, position, "right");
      position++;
    }

    const searchIcon = new St.Icon({
      icon_name: "system-search-symbolic",
      style_class: "system-status-icon",
      y_align: Clutter.ActorAlign.CENTER,
    });
    this._searchButton = this._createStatusButton("Search", searchIcon, () => this._toggleSearch());
    Main.panel.addToStatusArea("macos-menu-bar-search", this._searchButton, position, "right");

    this._setupMacClock();
  }

  private _retryMacStatusArea(): void {
    if (this._statusAreaTimerId !== null) return;
    if (this._statusAreaRetries >= 20) return;

    this._statusAreaRetries++;
    this._statusAreaTimerId = GLib.timeout_add(GLib.PRIORITY_DEFAULT, 250, () => {
      this._statusAreaTimerId = null;
      if (this._settings) this._setupMacStatusArea();
      return GLib.SOURCE_REMOVE;
    });
  }

  private _setupMacClock(): void {
    const dateMenu = Main.panel.statusArea.dateMenu ?? null;
    if (!dateMenu) return;

    this._dateMenu = dateMenu;
    this._dateMenuChildren = dateMenu.get_children();
    for (const child of this._dateMenuChildren) dateMenu.remove_child(child);

    const dateContainer = dateMenu.container;
    const originalParent = dateContainer.get_parent();
    const rightBox = this._quickSettings?.container.get_parent() ?? null;
    if (originalParent && rightBox && originalParent !== rightBox) {
      this._dateMenuOriginalParent = originalParent;
      this._dateMenuOriginalIndex = originalParent.get_children().indexOf(dateContainer);
      originalParent.remove_child(dateContainer);
      rightBox.add_child(dateContainer);
    }

    this._desktopSettings = new Gio.Settings({ schema_id: "org.gnome.desktop.interface" });
    this._signals.connect(this._desktopSettings, "changed::clock-format", () =>
      this._updateClock(),
    );

    this._clockLabel = new St.Label({
      text: this._formatClock(),
      style_class: "macos-menubar-clock",
      x_align: Clutter.ActorAlign.CENTER,
      y_align: Clutter.ActorAlign.CENTER,
    });
    dateMenu.add_child(this._clockLabel);
    dateMenu.add_style_class_name("macos-menubar-button");
    dateMenu.add_style_class_name("macos-menubar-clock-button");

    this._clockSourceId = GLib.timeout_add_seconds(GLib.PRIORITY_DEFAULT, 1, () => {
      this._updateClock();
      return GLib.SOURCE_CONTINUE;
    });
  }

  private _formatClock(): string {
    const use24h = this._desktopSettings?.get_string("clock-format") === "24h";
    const format = use24h ? "%a %b %-d  %H:%M" : "%a %b %-d  %-I:%M %p";
    return GLib.DateTime.new_now_local().format(format) ?? "";
  }

  private _updateClock(): void {
    if (!this._clockLabel) return;

    const text = this._formatClock();
    if (this._clockLabel.text !== text) this._clockLabel.text = text;
  }

  private _createStatusButton(name: string, child: St.Widget, onClick: () => void): PanelButton {
    const button = new PanelMenu.Button(0.0, name, true);
    button.add_style_class_name("macos-menubar-button");
    button.add_style_class_name("macos-menubar-status-button");
    button.add_child(child);

    const gesture = new Clutter.ClickGesture();
    gesture.set_recognize_on_press(true);
    gesture.connect("recognize", () => onClick());
    button.add_action(gesture);

    return button;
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
    if (GLib.get_monotonic_time() - this._quickSettingsClosedAtUs < 250_000) return;

    quickSettings.menu.open();
  }

  private _toggleSearch(): void {
    Main.panel.closeQuickSettings();
    if (Main.overview.visible) Main.overview.hide();
    else Main.overview.focusSearch();
  }

  private _isPrivacyIndicator(child: Clutter.Actor): boolean {
    const qs = this._quickSettings;
    if (!qs) return false;

    return (
      child === qs._camera ||
      child === qs._remoteAccess ||
      child === qs._volumeInput ||
      child === qs._location
    );
  }

  private _createControlCenterIcon(): InstanceType<typeof St.DrawingArea> {
    const area = new St.DrawingArea({
      style_class: "macos-menubar-control-center-icon",
      width: 18,
      height: 16,
      y_align: Clutter.ActorAlign.CENTER,
    });

    area.connect("repaint", () => {
      const cr = area.get_context();
      const [r, g, b] = this._textColor === DARK_TEXT ? [0.11, 0.11, 0.12] : [1, 1, 1];
      cr.save();

      // Top toggle pill (knob on left)
      cr.setSourceRGBA(r, g, b, 0.92);
      cr.setLineWidth(1.2);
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

  private _teardownMacStatusArea(): void {
    this._statusSignals.disconnectAll();

    if (this._keyboardIndicator) {
      this._keyboardIndicator.container.visible = this._keyboardIndicatorWasVisible;
      this._keyboardIndicator = null;
      this._keyboardIndicatorWasVisible = true;
    }

    if (this._clockSourceId !== null) {
      GLib.source_remove(this._clockSourceId);
      this._clockSourceId = null;
    }

    if (this._dateMenu) {
      if (this._clockLabel) {
        this._clockLabel.get_parent()?.remove_child(this._clockLabel);
        this._clockLabel.destroy();
        this._clockLabel = null;
      }
      for (const child of this._dateMenuChildren) {
        if (!child.get_parent()) this._dateMenu.add_child(child);
      }
      this._dateMenuChildren = [];
      this._dateMenu.remove_style_class_name("macos-menubar-button");
      this._dateMenu.remove_style_class_name("macos-menubar-clock-button");

      if (this._dateMenuOriginalParent) {
        const dateContainer = this._dateMenu.container;
        dateContainer.get_parent()?.remove_child(dateContainer);
        if (this._dateMenuOriginalIndex >= 0) {
          this._dateMenuOriginalParent.insert_child_at_index(
            dateContainer,
            this._dateMenuOriginalIndex,
          );
        } else {
          this._dateMenuOriginalParent.add_child(dateContainer);
        }
        this._dateMenuOriginalParent = null;
        this._dateMenuOriginalIndex = -1;
      }

      this._dateMenu = null;
    }

    this._desktopSettings = null;

    const quickSettings = this._quickSettings;
    if (quickSettings) {
      if (this._controlCenterArea) {
        this._controlCenterArea.get_parent()?.remove_child(this._controlCenterArea);
        this._controlCenterArea.destroy();
        this._controlCenterArea = null;
      }

      if (this._networkIndicator) {
        this._networkIndicator.get_parent()?.remove_child(this._networkIndicator);
        quickSettings._indicators.add_child(this._networkIndicator);
        this._networkIndicator.reactive = this._networkIndicatorReactive;
      }

      if (this._systemIndicator) {
        this._systemIndicator.get_parent()?.remove_child(this._systemIndicator);
        quickSettings._indicators.add_child(this._systemIndicator);
        this._systemIndicator.reactive = this._systemIndicatorReactive;
      }

      for (const [child, visible] of this._quickSettingsHiddenVisibility) {
        if (child.get_parent()) child.visible = visible;
      }
      this._quickSettingsHiddenVisibility.clear();

      for (let i = 0; i < this._quickSettingsIndicatorOrder.length; i++) {
        const child = this._quickSettingsIndicatorOrder[i];
        if (child.get_parent() === quickSettings._indicators) {
          quickSettings._indicators.set_child_at_index(child, i);
        }
      }
      this._quickSettingsIndicatorOrder = [];

      quickSettings.remove_style_class_name("macos-menubar-button");
      quickSettings.remove_style_class_name("macos-menubar-status-button");
      quickSettings.remove_style_class_name("macos-menubar-control-center-button");
      quickSettings.accessible_name = this._quickSettingsAccessibleName;
      this._quickSettings = null;
    }

    this._networkIndicator = null;
    this._systemIndicator = null;
    this._networkIndicatorReactive = false;
    this._systemIndicatorReactive = false;
    this._quickSettingsAccessibleName = "";
    this._quickSettingsClosedAtUs = 0;
    this._statusAreaRetries = 0;

    for (const button of [this._batteryButton, this._wifiButton, this._searchButton]) {
      button?.destroy();
    }
    this._batteryButton = null;
    this._wifiButton = null;
    this._searchButton = null;
  }

  private _applyActivitiesVisibility(): void {
    if (!this._settings) return;

    if (!this._activities) {
      const activities = Main.panel.statusArea.activities as PanelButton | undefined;
      if (!activities) return;
      this._activities = activities;
      this._activitiesWasVisible = activities.container.visible;
    }

    const hide = this._settings.get_boolean("hide-activities");
    this._activities.container.visible = hide ? false : this._activitiesWasVisible;
  }

  private _applyVisibility(): void {
    if (!this._settings) return;

    for (const entry of this._entries.values()) {
      if (!entry.settingsKey) continue;
      const visible = this._settings.get_boolean(entry.settingsKey);
      entry.button.container.visible = visible;
    }

    const showIcon = this._settings.get_boolean("show-distro-icon");
    const showName = this._settings.get_boolean("show-app-name");

    if (this._appIcon) this._appIcon.visible = showIcon;
    if (this._appLabel) this._appLabel.visible = showName;
    if (this._appButton) this._appButton.container.visible = showIcon || showName;
  }

  private _applyIcon(): void {
    if (!this._settings || !this._appIcon) return;

    const mode = this._settings.get_string("distro-icon-mode");
    const customPath = this._settings.get_string("distro-icon-custom-path").trim();

    if (mode === "custom" && customPath.length > 0) {
      const file = Gio.File.new_for_path(customPath);
      if (file.query_exists(null)) {
        this._appIcon.gicon = Gio.FileIcon.new(file);
        return;
      }
    }

    this._appIcon.gicon = null;
    const override = this._settings.get_string("distro-icon-override").trim();
    this._appIcon.icon_name = this._resolveDistroIcon(override);
  }

  private _applyLabelStyle(): void {
    if (!this._settings) return;

    const size = this._settings.get_int("menu-bar-font-size");
    const style = `font-size: ${size}px; color: ${this._textColor};`;

    this._appLabel?.set_style(style);
    this._clockLabel?.set_style(style);
    for (const entry of this._entries.values()) {
      entry.label?.set_style(style);
    }
  }

  private _resolveDistroIcon(override: string): string {
    const candidates: string[] = [];
    if (override.length > 0) candidates.push(override);
    if (this._distro) candidates.push(...this._distro.logoCandidates);
    candidates.push(
      "start-here",
      "start-here-symbolic",
      "distributor-logo",
      "application-x-executable",
    );

    const theme = this._iconTheme;
    if (theme) {
      for (const candidate of candidates) {
        if (candidate.length > 0 && theme.has_icon(candidate)) return candidate;
      }
    }

    return "start-here-symbolic";
  }

  private _scheduleRefresh(): void {
    if (this._refreshSourceId !== null) return;

    this._refreshSourceId = GLib.idle_add(GLib.PRIORITY_DEFAULT_IDLE, () => {
      this._refreshSourceId = null;
      this._refreshNow();
      return GLib.SOURCE_REMOVE;
    });
  }

  private _refreshNow(): void {
    if (!this._settings) return;

    const app = this._getFocusedApp();
    this._appLabel?.set_text(app?.get_name() ?? "Desktop");

    for (const entry of this._entries.values()) {
      this._rebuildMenu(entry);
    }
  }

  private _rebuildMenu(entry: MenuEntry): void {
    entry.signals.disconnectAll();
    entry.menu.removeAll();

    switch (entry.id) {
      case "app":
        this._buildAppMenu(entry);
        break;
      case "file":
        this._buildFileMenu(entry);
        break;
      case "edit":
        this._buildEditMenu(entry);
        break;
      case "view":
        this._buildViewMenu(entry);
        break;
      case "window":
        this._buildWindowMenu(entry);
        break;
      case "help":
        this._buildHelpMenu(entry);
        break;
    }
  }

  private _buildAppMenu(entry: MenuEntry): void {
    const app = this._getFocusedApp();
    const window = this._getFocusedWindow();

    if (app) {
      this._addItem(
        entry,
        "New Window",
        () => this._getFocusedApp()?.open_new_window(-1),
        app.can_open_new_window(),
      );
      this._addItem(
        entry,
        `Quit ${app.get_name()}`,
        () => this._getFocusedApp()?.request_quit(),
        window !== null,
      );
      entry.menu.addMenuItem(new PopupMenu.PopupSeparatorMenuItem());
    }

    this._addItem(entry, "System Settings", () => openSettings());
    this._addItem(entry, "Extensions", () => openExtensions());
    entry.menu.addMenuItem(new PopupMenu.PopupSeparatorMenuItem());

    this._addItem(entry, "Lock Screen", () => lockScreen());
    this._addItem(entry, "Log Out…", () => logOut());
    this._addItem(entry, "Restart…", () => restart());
    this._addItem(entry, "Power Off…", () => powerOff());
  }

  private _buildFileMenu(entry: MenuEntry): void {
    const app = this._getFocusedApp();
    const window = this._getFocusedWindow();

    this._addItem(
      entry,
      "New Window",
      () => this._getFocusedApp()?.open_new_window(-1),
      app?.can_open_new_window() ?? false,
    );
    this._addItem(
      entry,
      "Close Window",
      () => this._getFocusedWindow()?.delete(global.get_current_time()),
      window !== null,
    );
    entry.menu.addMenuItem(new PopupMenu.PopupSeparatorMenuItem());
    this._addItem(
      entry,
      `Quit ${app?.get_name() ?? "Application"}`,
      () => this._getFocusedApp()?.request_quit(),
      app !== null,
    );
  }

  private _buildEditMenu(entry: MenuEntry): void {
    const keyboard = this._keyboard;
    const enabled = (keyboard?.available ?? false) && this._getFocusedWindow() !== null;

    this._addItem(entry, "Select All", () => keyboard?.sendControl(Clutter.KEY_a), enabled);
    this._addItem(entry, "Cut", () => keyboard?.sendControl(Clutter.KEY_x), enabled);
    this._addItem(entry, "Copy", () => keyboard?.sendControl(Clutter.KEY_c), enabled);
    this._addItem(entry, "Paste", () => keyboard?.sendControl(Clutter.KEY_v), enabled);
  }

  private _buildViewMenu(entry: MenuEntry): void {
    const window = this._getFocusedWindow();
    const fullscreen = window?.is_fullscreen() ?? false;
    const maximized =
      window !== null ? window.maximized_horizontally && window.maximized_vertically : false;
    const above = window?.is_above() ?? false;

    this._addItem(
      entry,
      fullscreen ? "Exit Fullscreen" : "Enter Fullscreen",
      () => {
        const current = this._getFocusedWindow();
        if (!current) return;
        if (current.is_fullscreen()) current.unmake_fullscreen();
        else current.make_fullscreen();
      },
      window !== null,
    );
    this._addItem(
      entry,
      maximized ? "Restore" : "Maximize",
      () => {
        const current = this._getFocusedWindow();
        if (!current) return;
        if (current.maximized_horizontally && current.maximized_vertically) current.unmaximize();
        else current.maximize();
      },
      window !== null,
    );
    this._addItem(
      entry,
      above ? "Unset Always on Top" : "Always on Top",
      () => {
        const current = this._getFocusedWindow();
        if (!current) return;
        if (current.is_above()) current.unmake_above();
        else current.make_above();
      },
      window !== null,
    );
  }

  private _buildWindowMenu(entry: MenuEntry): void {
    const window = this._getFocusedWindow();
    const workspace = global.workspace_manager.get_active_workspace();
    const workspaceIndex = workspace.index();
    const workspaceCount = global.workspace_manager.get_n_workspaces();
    const monitorCount = global.display.get_n_monitors();

    this._addItem(
      entry,
      "Minimize",
      () => this._getFocusedWindow()?.minimize(),
      window?.can_minimize() ?? false,
    );
    entry.menu.addMenuItem(new PopupMenu.PopupSeparatorMenuItem());

    this._addItem(
      entry,
      "Move to Workspace Left",
      () => {
        const active = global.workspace_manager.get_active_workspace();
        this._moveFocusedWindowToWorkspace(active.index() - 1);
      },
      window !== null && workspaceIndex > 0,
    );
    this._addItem(
      entry,
      "Move to Workspace Right",
      () => {
        const active = global.workspace_manager.get_active_workspace();
        this._moveFocusedWindowToWorkspace(active.index() + 1);
      },
      window !== null && workspaceIndex < workspaceCount - 1,
    );

    if (monitorCount > 1) {
      entry.menu.addMenuItem(new PopupMenu.PopupSeparatorMenuItem());
      this._addItem(
        entry,
        "Move to Next Monitor",
        () => this._moveFocusedWindowToNextMonitor(),
        window !== null,
      );
    }

    entry.menu.addMenuItem(new PopupMenu.PopupSeparatorMenuItem());
    this._addItem(
      entry,
      "Close Window",
      () => this._getFocusedWindow()?.delete(global.get_current_time()),
      window !== null,
    );
  }

  private _buildHelpMenu(entry: MenuEntry): void {
    this._addItem(entry, "GNOME Help", () => openHelp());
    this._addItem(entry, "Keyboard Shortcuts", () => openKeyboardShortcuts());
  }

  private _addItem(entry: MenuEntry, label: string, action: () => void, sensitive = true): void {
    const item = new PopupMenu.PopupMenuItem(label);
    item.setSensitive(sensitive);
    entry.signals.connect(item, "activate", () => action());
    entry.menu.addMenuItem(item);
  }

  private _moveFocusedWindowToWorkspace(index: number): void {
    if (index < 0) return;

    const window = this._getFocusedWindow();
    const workspace = global.workspace_manager.get_workspace_by_index(index);
    if (!window || !workspace) return;

    window.change_workspace(workspace);
  }

  private _moveFocusedWindowToNextMonitor(): void {
    const window = this._getFocusedWindow();
    const monitorCount = global.display.get_n_monitors();
    if (!window || monitorCount < 2) return;

    window.move_to_monitor((window.get_monitor() + 1) % monitorCount);
  }

  private _getFocusedApp(): Shell.App | null {
    return Shell.WindowTracker.get_default().focus_app;
  }

  private _getFocusedWindow(): Meta.Window | null {
    return (global.display.get_focus_window() as Meta.Window | null) ?? null;
  }
}
