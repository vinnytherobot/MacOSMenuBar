import Adw from "gi://Adw";
import Gio from "gi://Gio";
import GLib from "gi://GLib";
import Gtk from "gi://Gtk";
import { ExtensionPreferences } from "resource:///org/gnome/Shell/Extensions/js/extensions/prefs.js";
import { getDistroInfo } from "./lib/distro.js";
import { SignalManager } from "./lib/signalManager.js";

const BIND_FLAGS = 0 | 1 | 2 | 4; // DEFAULT | GET | SET | NO_SENSITIVITY

export default class MacosMenuBarPreferences extends ExtensionPreferences {
  private _signals = new SignalManager();

  async fillPreferencesWindow(window: Adw.PreferencesWindow): Promise<void> {
    const settings = this.getSettings();
    const distro = getDistroInfo();

    const page = new Adw.PreferencesPage({
      title: "General",
      icon_name: "preferences-system-symbolic",
    });
    window.add(page);

    const identityGroup = new Adw.PreferencesGroup({
      title: "Menu bar identity",
      description: "Distribution logo and application name shown at the start of the bar",
    });
    page.add(identityGroup);

    const detectedRow = new Adw.ActionRow({
      title: "Detected distribution",
      subtitle: distro.prettyName,
    });
    identityGroup.add(detectedRow);

    const showDistroRow = new Adw.SwitchRow({
      title: "Show distribution logo",
      subtitle: "Replaces the Apple logo with your distribution's logo",
    });
    settings.bind("show-distro-icon", showDistroRow, "active", BIND_FLAGS);
    identityGroup.add(showDistroRow);

    const iconModeRow = new Adw.ComboRow({
      title: "Icon source",
      subtitle: "Use the detected distribution logo or upload a custom image",
      model: Gtk.StringList.new(["Default (Distribution)", "Custom image"]),
    });
    iconModeRow.selected = settings.get_string("distro-icon-mode") === "custom" ? 1 : 0;
    identityGroup.add(iconModeRow);

    const customIconRow = new Adw.ActionRow({
      title: "Custom icon",
    });

    const customActionsBox = new Gtk.Box({
      orientation: Gtk.Orientation.HORIZONTAL,
      spacing: 6,
      valign: Gtk.Align.CENTER,
    });

    const chooseButton = new Gtk.Button({
      label: "Choose…",
      valign: Gtk.Align.CENTER,
    });
    const clearButton = new Gtk.Button({
      icon_name: "edit-clear-symbolic",
      tooltip_text: "Reset to default",
      valign: Gtk.Align.CENTER,
      css_classes: ["flat"],
    });
    customActionsBox.append(chooseButton);
    customActionsBox.append(clearButton);
    customIconRow.add_suffix(customActionsBox);
    identityGroup.add(customIconRow);

    const overrideRow = new Adw.EntryRow({
      title: "Icon override",
      text: settings.get_string("distro-icon-override"),
    });
    this._signals.connect(overrideRow, "changed", () => {
      settings.set_string("distro-icon-override", overrideRow.text);
    });
    this._signals.connect(settings, "changed::distro-icon-override", () => {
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
        : "No image selected (using default icon)";
      clearButton.sensitive = isCustom || customPath.length > 0;
    };

    this._signals.connect(iconModeRow, "notify::selected", () => {
      const nextMode = iconModeRow.selected === 1 ? "custom" : "default";
      if (settings.get_string("distro-icon-mode") !== nextMode) {
        settings.set_string("distro-icon-mode", nextMode);
      }
    });
    this._signals.connect(settings, "changed::distro-icon-mode", syncIconModeUi);
    this._signals.connect(settings, "changed::distro-icon-custom-path", syncIconModeUi);

    const removeStoredCustomIcon = (path: string): void => {
      const trimmed = path.trim();
      if (trimmed.length === 0) return;

      const dataDir = GLib.build_filenamev([GLib.get_user_data_dir(), "macos-menu-bar"]);
      if (!trimmed.startsWith(`${dataDir}/`)) return;

      const oldFile = Gio.File.new_for_path(trimmed);
      if (oldFile.query_exists(null)) oldFile.delete(null);
    };

    this._signals.connect(chooseButton, "clicked", () => {
      const dialog = new Gtk.FileDialog({
        title: "Choose Custom Menu Bar Icon",
        modal: true,
      });
      const filter = new Gtk.FileFilter();
      filter.set_name("Images");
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

          selectedFile.copy(destFile, Gio.FileCopyFlags.OVERWRITE, null, null);
          settings.set_string("distro-icon-custom-path", destPath);
          settings.set_string("distro-icon-mode", "custom");

          if (previousPath !== destPath) removeStoredCustomIcon(previousPath);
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

    this._signals.connect(clearButton, "clicked", () => {
      const previousPath = settings.get_string("distro-icon-custom-path");
      settings.set_string("distro-icon-custom-path", "");
      settings.set_string("distro-icon-mode", "default");
      removeStoredCustomIcon(previousPath);
    });

    syncIconModeUi();

    const showNameRow = new Adw.SwitchRow({
      title: "Show application name",
      subtitle: "Show the name of the focused application next to the logo",
    });
    settings.bind("show-app-name", showNameRow, "active", BIND_FLAGS);
    identityGroup.add(showNameRow);

    const menusGroup = new Adw.PreferencesGroup({
      title: "Menus",
      description: "Choose which top-level menus appear in the bar",
    });
    page.add(menusGroup);

    const menuRows: { key: string; title: string; subtitle: string }[] = [
      { key: "show-file-menu", title: "File", subtitle: "New windows, close and quit" },
      { key: "show-edit-menu", title: "Edit", subtitle: "Cut, copy, paste and select all" },
      { key: "show-view-menu", title: "View", subtitle: "Fullscreen, maximize and always on top" },
      { key: "show-window-menu", title: "Window", subtitle: "Minimize, workspace and monitor" },
      { key: "show-help-menu", title: "Help", subtitle: "GNOME help and keyboard shortcuts" },
    ];

    for (const menu of menuRows) {
      const row = new Adw.SwitchRow({ title: menu.title, subtitle: menu.subtitle });
      settings.bind(menu.key, row, "active", BIND_FLAGS);
      menusGroup.add(row);
    }

    const behaviorGroup = new Adw.PreferencesGroup({
      title: "Top bar behavior",
      description: "Integrate the menu bar with the rest of the GNOME top bar",
    });
    page.add(behaviorGroup);

    const hideActivitiesRow = new Adw.SwitchRow({
      title: "Hide Activities button",
      subtitle: "Remove GNOME's workspace indicator from the left side of the bar",
    });
    settings.bind("hide-activities", hideActivitiesRow, "active", BIND_FLAGS);
    behaviorGroup.add(hideActivitiesRow);

    const appearanceGroup = new Adw.PreferencesGroup({
      title: "Appearance",
      description: "Top bar colour, opacity and typography",
    });
    page.add(appearanceGroup);

    const backgroundRow = new Adw.EntryRow({
      title: "Background colour",
      text: settings.get_string("menu-bar-background-color"),
    });
    this._signals.connect(backgroundRow, "changed", () => {
      settings.set_string("menu-bar-background-color", backgroundRow.text);
    });
    this._signals.connect(settings, "changed::menu-bar-background-color", () => {
      const value = settings.get_string("menu-bar-background-color");
      if (backgroundRow.text !== value) backgroundRow.text = value;
    });
    appearanceGroup.add(backgroundRow);

    const opacityRow = new Adw.SpinRow({
      title: "Background opacity",
      subtitle: "Top bar background opacity (0-100%)",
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
      title: "Font size",
      subtitle: "Menu bar label size in pixels",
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

    this._signals.connect(window, "close-request", () => this._signals.disconnectAll());
  }
}
