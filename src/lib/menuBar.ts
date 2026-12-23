import Clutter from "gi://Clutter";
import Gio from "gi://Gio";
import GLib from "gi://GLib";
import type Meta from "gi://Meta";
import Pango from "gi://Pango";
import Shell from "gi://Shell";
import St from "gi://St";
import * as Main from "resource:///org/gnome/shell/ui/main.js";
import * as PanelMenu from "resource:///org/gnome/shell/ui/panelMenu.js";
import type * as PopupMenu from "resource:///org/gnome/shell/ui/popupMenu.js";
import {
  type ColorScheme,
  isMenuBarTheme,
  MENU_DARK_CLASS,
  MENU_LIGHT_CLASS,
  PANEL_DARK_CLASS,
  PANEL_LIGHT_CLASS,
  PANEL_STYLE_CLASS,
  panelInlineStyle,
  panelStyleMarker,
  resolvePanelAppearance,
} from "./appearance.js";
import { getDistroInfo } from "./distro.js";
import { KeyboardInjector } from "./keyboard.js";
import { MacClock } from "./macClock.js";
import {
  buildMenu,
  MENU_DEFINITIONS,
  type MenuContext,
  type MenuEntry,
  type MenuId,
} from "./menus.js";
import { SignalManager } from "./signalManager.js";
import { MacStatusArea } from "./statusArea.js";

const APP_ICON_SIZE = 16;

/**
 * macOS-style menu bar for GNOME Shell 51.
 *
 * Owns the lifecycle of the panel buttons, appearance, menu rebuilding and
 * coordinates the status area and clock controllers. Everything added to or
 * modified in the Shell panel is restored in disable().
 */
export class MenuBar {
  private _settings: Gio.Settings | null = null;
  private _desktopSettings: Gio.Settings | null = null;
  private _signals = new SignalManager();
  private _entries = new Map<MenuId, MenuEntry>();
  private _appButton: PanelMenu.Button | null = null;
  private _appLabel: St.Label | null = null;
  private _appIcon: St.Icon | null = null;
  private _appFallbackIcon: St.Icon | null = null;
  private _distro = getDistroInfo();
  private _iconTheme: InstanceType<typeof St.IconTheme> | null = null;
  private _keyboard: KeyboardInjector | null = null;
  private _refreshSourceId: number | null = null;
  private _panelOriginalStyle: string | null = null;
  private _panelStyleMarker = "";
  private _panelStyleGuardSourceId: number | null = null;
  private _textColor = "#f5f5f7";
  private _scheme: ColorScheme = "dark";
  private _statusArea: MacStatusArea | null = null;
  private _clock: MacClock | null = null;
  private _gettext: (text: string) => string = (text) => text;

  enable(settings: Gio.Settings, gettext: (text: string) => string): void {
    this._settings = settings;
    this._gettext = gettext;
    this._distro = getDistroInfo();
    this._iconTheme = St.IconTheme.new();
    this._keyboard = new KeyboardInjector();
    this._desktopSettings = new Gio.Settings({ schema_id: "org.gnome.desktop.interface" });

    this._panelOriginalStyle = Main.panel.get_style();
    Main.panel.add_style_class_name(PANEL_STYLE_CLASS);
    this._applyPanelStyle();
    this._signals.connect(Main.panel, "style-changed", () => this._schedulePanelStyleGuard());

    this._createButtons();
    this._applyVisibility();
    this._applyIcon();
    this._applyMenuTheme();

    this._clock = new MacClock(this._desktopSettings);
    this._clock.enable();
    this._applyLabelStyle();
    this._applyIconSize();

    this._statusArea = new MacStatusArea({
      settings,
      gettext,
      getTextColor: () => this._textColor,
      getIconSize: () => this._getIconSize(),
      onReady: () => {
        if (this._clock && !this._clock.enabled) this._clock.enable();
        this._clock?.relocate();
        this._applyLabelStyle();
        this._applyIconSize();
      },
    });
    this._statusArea.enable();

    const tracker = Shell.WindowTracker.get_default();
    this._signals.connect(tracker, "notify::focus-app", () => this._scheduleContextRefresh());

    const appSystem = Shell.AppSystem.get_default();
    this._signals.connect(appSystem, "app-state-changed", () => this._scheduleContextRefresh());

    for (const key of [
      "show-distro-icon",
      "show-app-name",
      "show-app-menu",
      ...MENU_DEFINITIONS.map((definition) => definition.settingsKey).filter(
        (key): key is string => key !== null,
      ),
    ]) {
      this._signals.connect(settings, `changed::${key}`, () => this._applyVisibility());
    }

    for (const key of ["distro-icon-mode", "distro-icon-custom-path", "distro-icon-override"]) {
      this._signals.connect(settings, `changed::${key}`, () => this._applyIcon());
    }

    for (const key of ["menu-bar-theme", "menu-bar-background-color", "menu-bar-opacity"]) {
      this._signals.connect(settings, `changed::${key}`, () => this._applyPanelStyle());
    }

    this._signals.connect(this._desktopSettings, "changed::color-scheme", () => {
      if (this._settings?.get_string("menu-bar-theme") === "auto") {
        this._applyPanelStyle();
      }
    });

    this._signals.connect(settings, "changed::menu-bar-font-size", () => this._applyLabelStyle());
    this._signals.connect(settings, "changed::menu-bar-icon-size", () => this._applyIconSize());

    this._updateAppLabel();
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

    this._clock?.disable();
    this._clock = null;

    this._statusArea?.destroy();
    this._statusArea = null;

    this._keyboard?.stop();
    this._keyboard = null;

    for (const entry of this._entries.values()) {
      entry.signals.disconnectAll();
      entry.button.destroy();
    }
    this._entries.clear();

    this._appButton = null;
    this._appLabel = null;
    this._appIcon = null;
    this._appFallbackIcon = null;
    this._iconTheme = null;

    Main.panel.remove_style_class_name(PANEL_STYLE_CLASS);
    Main.panel.remove_style_class_name(PANEL_DARK_CLASS);
    Main.panel.remove_style_class_name(PANEL_LIGHT_CLASS);
    Main.panel.set_style(this._panelOriginalStyle);
    this._panelOriginalStyle = null;
    this._textColor = "#f5f5f7";
    this._scheme = "dark";
    this._panelStyleMarker = "";
    this._desktopSettings = null;
    this._settings = null;
    this._gettext = (text) => text;
  }

  private _createButtons(): void {
    let position = 1;

    for (const definition of MENU_DEFINITIONS) {
      if (definition.id === "app") {
        const appButton = this._createAppButton();
        this._appButton = appButton;
        Main.panel.addToStatusArea(definition.role, appButton, position++, "left");
        this._entries.set(definition.id, {
          id: definition.id,
          role: definition.role,
          settingsKey: definition.settingsKey,
          button: appButton,
          menu: appButton.menu as PopupMenu.PopupMenu,
          label: null,
          signals: new SignalManager(),
        });
        continue;
      }

      const labelText = this._gettext(definition.label);
      const button = new PanelMenu.Button(0.0, labelText);
      button.add_style_class_name("macos-menubar-button");
      button.accessible_name = labelText;

      const label = new St.Label({
        text: labelText,
        style_class: "macos-menubar-label",
        y_align: Clutter.ActorAlign.CENTER,
      });
      label.clutter_text.ellipsize = Pango.EllipsizeMode.NONE;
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
      // PopupMenu.open() refuses to open an empty menu. Build the initial
      // contents now and rebuild again on every open to keep them current.
      this._rebuildMenu(entry);
      this._signals.connect(entry.menu, "open-state-changed", (_menu, open) => {
        if (open) this._rebuildMenu(entry);
      });
    }
  }

  private _createAppButton(): PanelMenu.Button {
    const button = new PanelMenu.Button(0.0, this._gettext("Application menu"));
    button.add_style_class_name("macos-menubar-button");
    button.add_style_class_name("macos-menubar-app-button");
    button.accessible_name = this._gettext("Application menu");

    const box = new St.BoxLayout({
      style_class: "macos-menubar-app",
      y_align: Clutter.ActorAlign.CENTER,
    });

    const iconSize = this._getIconSize();
    this._appIcon = new St.Icon({
      style_class: "macos-menubar-app-icon",
      icon_size: iconSize,
      fallback_icon_name: "start-here-symbolic",
      y_align: Clutter.ActorAlign.CENTER,
    });
    box.add_child(this._appIcon);

    this._appLabel = new St.Label({
      style_class: "macos-menubar-app-label",
      text: this._gettext("Desktop"),
      y_align: Clutter.ActorAlign.CENTER,
    });
    this._appLabel.clutter_text.ellipsize = Pango.EllipsizeMode.END;
    box.add_child(this._appLabel);

    this._appFallbackIcon = new St.Icon({
      style_class: "macos-menubar-app-icon",
      icon_name: "open-menu-symbolic",
      fallback_icon_name: "start-here-symbolic",
      icon_size: iconSize,
      y_align: Clutter.ActorAlign.CENTER,
    });
    box.add_child(this._appFallbackIcon);

    button.add_child(box);
    (button.menu as PopupMenu.PopupMenu).actor.add_style_class_name("macos-menubar-menu");
    return button;
  }

  private _systemColorScheme(): ColorScheme {
    return this._desktopSettings?.get_string("color-scheme") === "prefer-dark" ? "dark" : "light";
  }

  private _applyPanelStyle(): void {
    if (!this._settings) return;

    const themeSetting = this._settings.get_string("menu-bar-theme");
    const theme = isMenuBarTheme(themeSetting) ? themeSetting : "custom";
    const appearance = resolvePanelAppearance({
      theme,
      systemColorScheme: this._systemColorScheme(),
      backgroundColor: this._settings.get_string("menu-bar-background-color"),
      opacityPercent: this._settings.get_int("menu-bar-opacity"),
    });

    this._scheme = appearance.scheme;
    this._textColor = appearance.textColor;
    this._panelStyleMarker = panelStyleMarker(appearance);

    Main.panel.remove_style_class_name(PANEL_DARK_CLASS);
    Main.panel.remove_style_class_name(PANEL_LIGHT_CLASS);
    Main.panel.add_style_class_name(
      appearance.scheme === "dark" ? PANEL_DARK_CLASS : PANEL_LIGHT_CLASS,
    );
    Main.panel.set_style(panelInlineStyle(appearance));

    this._applyMenuTheme();
    this._applyLabelStyle();
    this._statusArea?.refreshAppearance();
  }

  private _applyMenuTheme(): void {
    for (const entry of this._entries.values()) {
      const actor = entry.menu.actor;
      actor.remove_style_class_name(MENU_DARK_CLASS);
      actor.remove_style_class_name(MENU_LIGHT_CLASS);
      actor.add_style_class_name(this._scheme === "dark" ? MENU_DARK_CLASS : MENU_LIGHT_CLASS);
    }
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

  private _applyVisibility(): void {
    if (!this._settings) return;

    for (const entry of this._entries.values()) {
      if (!entry.settingsKey) continue;
      entry.button.container.visible = this._settings.get_boolean(entry.settingsKey);
    }

    const showAppMenu = this._settings.get_boolean("show-app-menu");
    const showIcon = this._settings.get_boolean("show-distro-icon");
    const showName = this._settings.get_boolean("show-app-name");
    const showFallback = !showIcon && !showName;

    if (this._appIcon) this._appIcon.visible = showIcon;
    if (this._appLabel) this._appLabel.visible = showName;
    if (this._appFallbackIcon) this._appFallbackIcon.visible = showFallback;
    if (this._appButton) this._appButton.container.visible = showAppMenu;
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

  private _getIconSize(): number {
    if (!this._settings) return APP_ICON_SIZE;
    return Math.min(28, Math.max(12, this._settings.get_int("menu-bar-icon-size")));
  }

  private _applyIconSize(): void {
    const size = this._getIconSize();
    if (this._appIcon) this._appIcon.icon_size = size;
    if (this._appFallbackIcon) this._appFallbackIcon.icon_size = size;
    this._statusArea?.refreshAppearance();
  }

  private _applyLabelStyle(): void {
    if (!this._settings) return;

    const size = Math.min(18, Math.max(9, this._settings.get_int("menu-bar-font-size")));
    const style = `font-size: ${size}px; color: ${this._textColor};`;

    this._appLabel?.set_style(`${style} max-width: 260px;`);
    this._clock?.applyTextStyle(style);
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

  private _updateAppLabel(): void {
    const app = this._getFocusedApp();
    const name = app?.get_name() ?? this._gettext("Desktop");
    this._appLabel?.set_text(name);
    if (this._appButton) {
      this._appButton.accessible_name = app
        ? `${this._gettext("Application menu")}: ${name}`
        : this._gettext("Application menu");
    }
  }

  private _scheduleContextRefresh(): void {
    if (this._refreshSourceId !== null) return;

    this._refreshSourceId = GLib.idle_add(GLib.PRIORITY_DEFAULT_IDLE, () => {
      this._refreshSourceId = null;
      if (!this._settings) return GLib.SOURCE_REMOVE;

      this._updateAppLabel();
      for (const entry of this._entries.values()) {
        if (entry.menu.isOpen) this._rebuildMenu(entry);
      }
      return GLib.SOURCE_REMOVE;
    });
  }

  private _rebuildMenu(entry: MenuEntry): void {
    if (!this._keyboard) return;
    buildMenu(entry, this._menuContext());
  }

  private _menuContext(): MenuContext {
    return {
      t: this._gettext,
      getFocusedApp: () => this._getFocusedApp(),
      getFocusedWindow: () => this._getFocusedWindow(),
      keyboard: this._keyboard as KeyboardInjector,
    };
  }

  private _getFocusedApp(): Shell.App | null {
    return Shell.WindowTracker.get_default().focus_app;
  }

  private _getFocusedWindow(): Meta.Window | null {
    return global.display.get_focus_window();
  }
}
