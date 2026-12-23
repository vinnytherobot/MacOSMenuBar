import Adw from "gi://Adw";
import Gdk from "gi://Gdk";
import Gio from "gi://Gio";
import GLib from "gi://GLib";
import Gtk from "gi://Gtk";
import { ExtensionPreferences } from "resource:///org/gnome/Shell/Extensions/js/extensions/prefs.js";
import { normalizeHexColor } from "./lib/appearance.js";
import { getDistroInfo } from "./lib/distro.js";
import { SignalManager } from "./lib/signalManager.js";

const BIND_FLAGS = Gio.SettingsBindFlags.DEFAULT | Gio.SettingsBindFlags.NO_SENSITIVITY;

const THEME_VALUES = ["custom", "auto", "light", "dark"] as const;

type CopyAsyncFile = Gio.File & {
  copy_async(
    destination: Gio.File,
    flags: Gio.FileCopyFlags,
    ioPriority: number,
    cancellable: Gio.Cancellable | null,
    progressCallback: null,
    callback: (source: CopyAsyncFile, result: Gio.AsyncResult) => void,
  ): void;
  copy_finish(result: Gio.AsyncResult): boolean;
};

function rgbaToHex(rgba: Gdk.RGBA): string {
  const channel = (value: number): string =>
    Math.max(0, Math.min(255, Math.round(value * 255)))
      .toString(16)
      .padStart(2, "0");
  return `#${channel(rgba.red)}${channel(rgba.green)}${channel(rgba.blue)}`;
}

function parseHexToRgba(hex: string): Gdk.RGBA {
  const rgba = new Gdk.RGBA();
  rgba.parse(normalizeHexColor(hex));
  return rgba;
}

export default class MacosMenuBarPreferences extends ExtensionPreferences {
  private _signals = new SignalManager();
  private _closed = false;

  async fillPreferencesWindow(window: Adw.PreferencesWindow): Promise<void> {
    this._closed = false;
    this._signals = new SignalManager();
    const settings = this.getSettings();
    const distro = getDistroInfo();
    const t = this.gettext.bind(this);
    const bind = this._signals.connect.bind(this._signals);

    window.search_enabled = true;

    const barPage = new Adw.PreferencesPage({
      title: t("Bar"),
      icon_name: "preferences-system-symbolic",
    });
    const menusPage = new Adw.PreferencesPage({
      title: t("Menus"),
      icon_name: "open-menu-symbolic",
    });
    const statusPage = new Adw.PreferencesPage({
      title: t("Status"),
      icon_name: "preferences-desktop-display-symbolic",
    });
    const appearancePage = new Adw.PreferencesPage({
      title: t("Appearance"),
      icon_name: "applications-graphics-symbolic",
    });
    window.add(barPage);
    window.add(menusPage);
    window.add(statusPage);
    window.add(appearancePage);

    const removeStoredCustomIcon = (path: string): void => {
      const trimmed = path.trim();
      if (trimmed.length === 0) return;

      const dataDir = GLib.canonicalize_filename(
        GLib.build_filenamev([GLib.get_user_data_dir(), "macos-menu-bar"]),
        null,
      );
      const canonicalPath = GLib.canonicalize_filename(trimmed, null);
      if (!canonicalPath.startsWith(`${dataDir}/`)) return;

      try {
        const oldFile = Gio.File.new_for_path(canonicalPath);
        if (oldFile.query_exists(null)) oldFile.delete(null);
      } catch (error) {
        console.warn(`macOS Menu Bar: could not remove old custom icon: ${error}`);
      }
    };

    const addResetRow = (
      group: Adw.PreferencesGroup,
      title: string,
      keys: string[],
      onReset?: () => void,
    ): void => {
      const row = new Adw.ActionRow({
        title,
        subtitle: t("Restore the default values for this section"),
      });
      const resetButton = new Gtk.Button({
        label: t("Reset"),
        valign: Gtk.Align.CENTER,
      });
      resetButton.add_css_class("flat");
      bind(resetButton, "clicked", () => {
        onReset?.();
        for (const key of keys) settings.reset(key);
      });
      row.add_suffix(resetButton);
      group.add(row);
    };

    const identityGroup = new Adw.PreferencesGroup({
      title: t("Menu bar identity"),
      description: t("Distribution logo, application name and application menu"),
    });
    barPage.add(identityGroup);

    const detectedRow = new Adw.ActionRow({
      title: t("Detected distribution"),
      subtitle: distro.prettyName,
    });
    identityGroup.add(detectedRow);

    const showDistroRow = new Adw.SwitchRow({
      title: t("Show distribution logo"),
      subtitle: t("Replaces the Apple logo with your distribution's logo"),
    });
    settings.bind("show-distro-icon", showDistroRow, "active", BIND_FLAGS);
    identityGroup.add(showDistroRow);

    const iconModeRow = new Adw.ComboRow({
      title: t("Icon source"),
      subtitle: t("Use the detected distribution logo or upload a custom image"),
      model: Gtk.StringList.new([t("Default (Distribution)"), t("Custom image")]),
    });
    identityGroup.add(iconModeRow);

    const customIconRow = new Adw.ActionRow({
      title: t("Custom icon"),
    });

    const preview = Gtk.Picture.new_for_filename(null);
    preview.width_request = 28;
    preview.height_request = 28;
    preview.content_fit = Gtk.ContentFit.CONTAIN;
    preview.valign = Gtk.Align.CENTER;
    customIconRow.add_prefix(preview);

    const customActionsBox = new Gtk.Box({
      orientation: Gtk.Orientation.HORIZONTAL,
      spacing: 6,
      valign: Gtk.Align.CENTER,
    });
    const chooseButton = new Gtk.Button({
      label: t("Choose…"),
      valign: Gtk.Align.CENTER,
    });
    const clearButton = new Gtk.Button({
      icon_name: "edit-clear-symbolic",
      tooltip_text: t("Reset to default"),
      valign: Gtk.Align.CENTER,
    });
    clearButton.add_css_class("flat");
    customActionsBox.append(chooseButton);
    customActionsBox.append(clearButton);
    customIconRow.add_suffix(customActionsBox);
    identityGroup.add(customIconRow);

    const overrideRow = new Adw.EntryRow({
      title: t("Icon override"),
      text: settings.get_string("distro-icon-override"),
    });
    bind(overrideRow, "changed", () => {
      settings.set_string("distro-icon-override", overrideRow.text);
    });
    bind(settings, "changed::distro-icon-override", () => {
      const value = settings.get_string("distro-icon-override");
      if (overrideRow.text !== value) overrideRow.text = value;
    });
    identityGroup.add(overrideRow);

    const syncIconModeUi = (): void => {
      const isCustom = settings.get_string("distro-icon-mode") === "custom";
      const expectedIndex = isCustom ? 1 : 0;
      if (iconModeRow.selected !== expectedIndex) iconModeRow.selected = expectedIndex;

      customIconRow.visible = isCustom;
      overrideRow.visible = !isCustom;

      const customPath = settings.get_string("distro-icon-custom-path").trim();
      const hasCustomFile =
        customPath.length > 0 && Gio.File.new_for_path(customPath).query_exists(null);
      customIconRow.subtitle = hasCustomFile
        ? GLib.path_get_basename(customPath)
        : t("No image selected (using default icon)");
      preview.visible = isCustom && hasCustomFile;
      preview.set_filename(hasCustomFile ? customPath : null);
      clearButton.sensitive = isCustom || customPath.length > 0;
    };

    bind(iconModeRow, "notify::selected", () => {
      const nextMode = iconModeRow.selected === 1 ? "custom" : "default";
      if (settings.get_string("distro-icon-mode") !== nextMode) {
        settings.set_string("distro-icon-mode", nextMode);
      }
    });
    bind(settings, "changed::distro-icon-mode", syncIconModeUi);
    bind(settings, "changed::distro-icon-custom-path", syncIconModeUi);

    bind(chooseButton, "clicked", () => {
      const dialog = new Gtk.FileDialog({
        title: t("Choose Custom Menu Bar Icon"),
        modal: true,
      });
      const filter = new Gtk.FileFilter();
      filter.set_name(t("Images"));
      filter.add_pixbuf_formats();
      filter.add_mime_type("image/svg+xml");

      const filters = Gio.ListStore.new(Gtk.FileFilter.$gtype);
      filters.append(filter);
      dialog.set_filters(filters);
      dialog.set_default_filter(filter);

      dialog.open(window, null, (_source, result) => {
        try {
          const selectedFile = dialog.open_finish(result);
          if (!selectedFile) return;

          const dataDir = GLib.build_filenamev([GLib.get_user_data_dir(), "macos-menu-bar"]);
          const dirFile = Gio.File.new_for_path(dataDir);
          if (!dirFile.query_exists(null)) dirFile.make_directory_with_parents(null);

          const previousPath = settings.get_string("distro-icon-custom-path");
          const baseName = selectedFile.get_basename() ?? "custom-icon.png";
          const dotIndex = baseName.lastIndexOf(".");
          const ext = dotIndex >= 0 ? baseName.slice(dotIndex).toLowerCase() : "";
          const destPath = GLib.build_filenamev([dataDir, `custom-icon-${Date.now()}${ext}`]);
          const destFile = Gio.File.new_for_path(destPath);

          const sourceFile = selectedFile as unknown as CopyAsyncFile;
          sourceFile.copy_async(
            destFile,
            Gio.FileCopyFlags.OVERWRITE,
            GLib.PRIORITY_DEFAULT,
            null,
            null,
            (source, copyResult) => {
              try {
                source.copy_finish(copyResult);
              } catch (error) {
                console.warn(`macOS Menu Bar: failed to copy custom icon: ${error}`);
                try {
                  if (destFile.query_exists(null)) destFile.delete(null);
                } catch {
                  // Ignore cleanup failures for a partially copied file.
                }
                return;
              }

              if (this._closed) {
                removeStoredCustomIcon(destPath);
                return;
              }

              settings.set_string("distro-icon-custom-path", destPath);
              settings.set_string("distro-icon-mode", "custom");
              if (previousPath !== destPath) removeStoredCustomIcon(previousPath);
            },
          );
        } catch (error) {
          if (
            !(
              error instanceof GLib.Error &&
              error.matches(Gtk.DialogError, Gtk.DialogError.DISMISSED)
            )
          ) {
            console.warn(`macOS Menu Bar: failed to load custom icon: ${error}`);
          }
        }
      });
    });

    bind(clearButton, "clicked", () => {
      const previousPath = settings.get_string("distro-icon-custom-path");
      settings.set_string("distro-icon-custom-path", "");
      settings.set_string("distro-icon-mode", "default");
      removeStoredCustomIcon(previousPath);
    });

    const showNameRow = new Adw.SwitchRow({
      title: t("Show application name"),
      subtitle: t("Show the name of the focused application next to the logo"),
    });
    settings.bind("show-app-name", showNameRow, "active", BIND_FLAGS);
    identityGroup.add(showNameRow);

    const showAppMenuRow = new Adw.SwitchRow({
      title: t("Show application menu"),
      subtitle: t("Keep the application and system menu accessible"),
    });
    settings.bind("show-app-menu", showAppMenuRow, "active", BIND_FLAGS);
    identityGroup.add(showAppMenuRow);

    addResetRow(
      identityGroup,
      t("Reset bar settings"),
      [
        "show-distro-icon",
        "distro-icon-mode",
        "distro-icon-custom-path",
        "distro-icon-override",
        "show-app-name",
        "show-app-menu",
      ],
      () => removeStoredCustomIcon(settings.get_string("distro-icon-custom-path")),
    );

    syncIconModeUi();

    const menusGroup = new Adw.PreferencesGroup({
      title: t("Top-level menus"),
      description: t("Choose which menus appear in the bar"),
    });
    menusPage.add(menusGroup);

    const menuRows: { key: string; title: string; subtitle: string }[] = [
      {
        key: "show-file-menu",
        title: t("File"),
        subtitle: t("New windows, close and quit"),
      },
      {
        key: "show-edit-menu",
        title: t("Edit"),
        subtitle: t("Undo, redo, clipboard, select all and find"),
      },
      {
        key: "show-view-menu",
        title: t("View"),
        subtitle: t("Fullscreen, maximize and always on top"),
      },
      {
        key: "show-window-menu",
        title: t("Window"),
        subtitle: t("Application windows, minimize, workspace and monitor"),
      },
      {
        key: "show-help-menu",
        title: t("Help"),
        subtitle: t("GNOME help and keyboard shortcuts"),
      },
    ];

    for (const menu of menuRows) {
      const row = new Adw.SwitchRow({ title: menu.title, subtitle: menu.subtitle });
      settings.bind(menu.key, row, "active", BIND_FLAGS);
      menusGroup.add(row);
    }

    addResetRow(
      menusGroup,
      t("Reset menu visibility"),
      menuRows.map((menu) => menu.key),
    );

    const statusGroup = new Adw.PreferencesGroup({
      title: t("Top bar behavior"),
      description: t("Integrate the menu bar with the rest of the GNOME top bar"),
    });
    statusPage.add(statusGroup);

    const hideActivitiesRow = new Adw.SwitchRow({
      title: t("Hide Activities button"),
      subtitle: t("Remove GNOME's workspace indicator from the left side of the bar"),
    });
    settings.bind("hide-activities", hideActivitiesRow, "active", BIND_FLAGS);
    statusGroup.add(hideActivitiesRow);

    const statusInfoGroup = new Adw.PreferencesGroup({
      title: t("Status area"),
    });
    statusPage.add(statusInfoGroup);
    const statusInfoRow = new Adw.ActionRow({
      title: t("GNOME status integration"),
      subtitle: t(
        "Battery percentage follows GNOME's Show Battery Percentage setting. Search and Control Center reflect their active state.",
      ),
    });
    statusInfoRow.add_prefix(
      new Gtk.Image({
        icon_name: "dialog-information-symbolic",
        valign: Gtk.Align.CENTER,
      }),
    );
    statusInfoGroup.add(statusInfoRow);
    addResetRow(statusGroup, t("Reset status settings"), ["hide-activities"]);

    const appearanceGroup = new Adw.PreferencesGroup({
      title: t("Top bar appearance"),
      description: t("Theme, colours, opacity, typography and icon size"),
    });
    appearancePage.add(appearanceGroup);

    const themeRow = new Adw.ComboRow({
      title: t("Theme"),
      subtitle: t("Follow GNOME's light/dark preference or force a palette"),
      model: Gtk.StringList.new([t("Custom colour"), t("Follow GNOME"), t("Light"), t("Dark")]),
    });
    appearanceGroup.add(themeRow);

    const backgroundRow = new Adw.ActionRow({
      title: t("Background colour"),
      subtitle: settings.get_string("menu-bar-background-color"),
    });
    appearanceGroup.add(backgroundRow);

    const colorDialog = new Gtk.ColorDialog({
      title: t("Menu Bar Background Colour"),
      modal: true,
      with_alpha: false,
    });
    const colorButton = new Gtk.ColorDialogButton({
      dialog: colorDialog,
      valign: Gtk.Align.CENTER,
    });
    colorButton.rgba = parseHexToRgba(settings.get_string("menu-bar-background-color"));
    backgroundRow.add_suffix(colorButton);

    const opacityRow = new Adw.SpinRow({
      title: t("Background opacity"),
      subtitle: t("Top bar background opacity (0-100%)"),
      adjustment: new Gtk.Adjustment({
        lower: 0,
        upper: 100,
        step_increment: 5,
        page_increment: 10,
        value: settings.get_int("menu-bar-opacity"),
      }),
    });
    settings.bind("menu-bar-opacity", opacityRow, "value", BIND_FLAGS);
    appearanceGroup.add(opacityRow);

    const fontSizeRow = new Adw.SpinRow({
      title: t("Font size"),
      subtitle: t("Menu bar label size in pixels"),
      adjustment: new Gtk.Adjustment({
        lower: 9,
        upper: 18,
        step_increment: 1,
        page_increment: 2,
        value: settings.get_int("menu-bar-font-size"),
      }),
    });
    settings.bind("menu-bar-font-size", fontSizeRow, "value", BIND_FLAGS);
    appearanceGroup.add(fontSizeRow);

    const iconSizeRow = new Adw.SpinRow({
      title: t("Icon size"),
      subtitle: t("Distribution logo and status icon size in pixels"),
      adjustment: new Gtk.Adjustment({
        lower: 12,
        upper: 28,
        step_increment: 1,
        page_increment: 2,
        value: settings.get_int("menu-bar-icon-size"),
      }),
    });
    settings.bind("menu-bar-icon-size", iconSizeRow, "value", BIND_FLAGS);
    appearanceGroup.add(iconSizeRow);

    const syncAppearanceUi = (): void => {
      const theme = settings.get_string("menu-bar-theme");
      const themeIndex = THEME_VALUES.indexOf(theme as (typeof THEME_VALUES)[number]);
      const expectedIndex = themeIndex >= 0 ? themeIndex : 0;
      if (themeRow.selected !== expectedIndex) themeRow.selected = expectedIndex;

      const isCustom = THEME_VALUES[expectedIndex] === "custom";
      backgroundRow.sensitive = isCustom;
      const hex = normalizeHexColor(settings.get_string("menu-bar-background-color"));
      backgroundRow.subtitle = isCustom ? hex : t("Only used with the Custom colour theme");
      if (rgbaToHex(colorButton.rgba) !== hex) {
        colorButton.rgba = parseHexToRgba(hex);
      }
    };

    bind(themeRow, "notify::selected", () => {
      const nextTheme = THEME_VALUES[themeRow.selected] ?? "custom";
      if (settings.get_string("menu-bar-theme") !== nextTheme) {
        settings.set_string("menu-bar-theme", nextTheme);
      }
    });
    bind(settings, "changed::menu-bar-theme", syncAppearanceUi);
    bind(settings, "changed::menu-bar-background-color", syncAppearanceUi);
    bind(colorButton, "notify::rgba", () => {
      const hex = rgbaToHex(colorButton.rgba);
      if (settings.get_string("menu-bar-background-color") !== hex) {
        settings.set_string("menu-bar-background-color", hex);
      }
    });

    syncAppearanceUi();

    addResetRow(appearanceGroup, t("Reset appearance"), [
      "menu-bar-theme",
      "menu-bar-background-color",
      "menu-bar-opacity",
      "menu-bar-font-size",
      "menu-bar-icon-size",
    ]);

    bind(window, "close-request", () => {
      this._closed = true;
      this._signals.disconnectAll();
    });
  }
}
