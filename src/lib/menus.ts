import Clutter from "gi://Clutter";
import type Meta from "gi://Meta";
import Pango from "gi://Pango";
import type Shell from "gi://Shell";
import St from "gi://St";
import type * as PanelMenu from "resource:///org/gnome/shell/ui/panelMenu.js";
import * as PopupMenu from "resource:///org/gnome/shell/ui/popupMenu.js";
import type { KeyboardInjector } from "./keyboard.js";
import type { SignalManager } from "./signalManager.js";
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

export type MenuId = "app" | "file" | "edit" | "view" | "window" | "help";

export interface MenuEntry {
  id: MenuId;
  role: string;
  settingsKey: string | null;
  button: PanelMenu.Button;
  menu: PopupMenu.PopupMenu;
  label: St.Label | null;
  signals: SignalManager;
}

export interface MenuDefinition {
  id: MenuId;
  label: string;
  role: string;
  settingsKey: string | null;
}

export const MENU_DEFINITIONS: MenuDefinition[] = [
  { id: "app", label: "", role: "macos-menu-bar-app", settingsKey: null },
  { id: "file", label: "File", role: "macos-menu-bar-file", settingsKey: "show-file-menu" },
  { id: "edit", label: "Edit", role: "macos-menu-bar-edit", settingsKey: "show-edit-menu" },
  { id: "view", label: "View", role: "macos-menu-bar-view", settingsKey: "show-view-menu" },
  {
    id: "window",
    label: "Window",
    role: "macos-menu-bar-window",
    settingsKey: "show-window-menu",
  },
  { id: "help", label: "Help", role: "macos-menu-bar-help", settingsKey: "show-help-menu" },
];

export interface MenuContext {
  t: (text: string) => string;
  getFocusedApp(): Shell.App | null;
  getFocusedWindow(): Meta.Window | null;
  keyboard: KeyboardInjector;
}

interface AddItemOptions {
  sensitive?: boolean;
  shortcut?: string;
  ornament?: PopupMenu.Ornament;
  ellipsize?: boolean;
}

function addItem(
  entry: MenuEntry,
  label: string,
  action: () => void,
  options: AddItemOptions = {},
): void {
  const item = new PopupMenu.PopupMenuItem(label);
  item.setSensitive(options.sensitive ?? true);

  if (options.ornament !== undefined) {
    item.setOrnament(options.ornament);
  }
  if (options.ellipsize) {
    item.label.clutter_text.ellipsize = Pango.EllipsizeMode.END;
    item.label.x_expand = true;
    item.label.set_style("max-width: 420px;");
  }
  if (options.shortcut) {
    item.label.x_expand = true;
    const shortcutLabel = new St.Label({
      text: options.shortcut,
      style_class: "macos-menubar-shortcut",
      y_align: Clutter.ActorAlign.CENTER,
    });
    item.add_child(shortcutLabel);
  }

  item.accessible_name = options.shortcut ? `${label} (${options.shortcut})` : label;
  entry.signals.connect(item, "activate", () => action());
  entry.menu.addMenuItem(item);
}

function addSeparator(entry: MenuEntry): void {
  entry.menu.addMenuItem(new PopupMenu.PopupSeparatorMenuItem());
}

function getAppActions(app: Shell.App): { id: string; label: string }[] {
  try {
    const appInfo = app.get_app_info();
    if (!appInfo) return [];
    return appInfo.list_actions().map((action) => ({
      id: action,
      label: appInfo.get_action_name(action) || action,
    }));
  } catch (error) {
    console.warn(`macOS Menu Bar: could not read application actions: ${error}`);
    return [];
  }
}

function buildAppMenu(entry: MenuEntry, ctx: MenuContext): void {
  const app = ctx.getFocusedApp();
  const window = ctx.getFocusedWindow();

  if (app) {
    const actions = getAppActions(app);
    const hasNewWindowAction = actions.some((action) => action.id === "new-window");

    if (!hasNewWindowAction) {
      addItem(entry, ctx.t("New Window"), () => ctx.getFocusedApp()?.open_new_window(-1), {
        sensitive: app.can_open_new_window(),
      });
    }

    for (const action of actions) {
      addItem(entry, action.label, () => {
        try {
          app.launch_action(action.id, global.get_current_time(), -1);
        } catch (error) {
          console.warn(`macOS Menu Bar: could not launch action ${action.id}: ${error}`);
        }
      });
    }

    addItem(
      entry,
      ctx.t("Quit %s").replace("%s", app.get_name()),
      () => {
        ctx.getFocusedApp()?.request_quit();
      },
      { sensitive: window !== null },
    );
    addSeparator(entry);
  }

  addItem(entry, ctx.t("System Settings"), () => openSettings());
  addItem(entry, ctx.t("Extensions"), () => openExtensions());
  addSeparator(entry);

  addItem(entry, ctx.t("Lock Screen"), () => lockScreen());
  addItem(entry, ctx.t("Log Out…"), () => logOut());
  addItem(entry, ctx.t("Restart…"), () => restart());
  addItem(entry, ctx.t("Power Off…"), () => powerOff());
}

function buildFileMenu(entry: MenuEntry, ctx: MenuContext): void {
  const app = ctx.getFocusedApp();
  const window = ctx.getFocusedWindow();

  addItem(entry, ctx.t("New Window"), () => ctx.getFocusedApp()?.open_new_window(-1), {
    sensitive: app?.can_open_new_window() ?? false,
  });
  addItem(
    entry,
    ctx.t("Close Window"),
    () => ctx.getFocusedWindow()?.delete(global.get_current_time()),
    { sensitive: window !== null },
  );
  addSeparator(entry);
  addItem(
    entry,
    ctx.t("Quit %s").replace("%s", app?.get_name() ?? ctx.t("Application")),
    () => ctx.getFocusedApp()?.request_quit(),
    { sensitive: app !== null },
  );
}

function buildEditMenu(entry: MenuEntry, ctx: MenuContext): void {
  const keyboard = ctx.keyboard;
  const started = keyboard.start();
  const enabled = started && ctx.getFocusedWindow() !== null;
  const send = (modifiers: readonly number[], keyval: number): (() => void) => {
    return () => {
      keyboard.sendShortcut(modifiers, keyval);
    };
  };

  addItem(entry, ctx.t("Undo"), send([Clutter.KEY_Control_L], Clutter.KEY_z), {
    sensitive: enabled,
    shortcut: "Ctrl+Z",
  });
  addItem(entry, ctx.t("Redo"), send([Clutter.KEY_Control_L, Clutter.KEY_Shift_L], Clutter.KEY_z), {
    sensitive: enabled,
    shortcut: "Ctrl+Shift+Z",
  });
  addSeparator(entry);

  addItem(entry, ctx.t("Cut"), send([Clutter.KEY_Control_L], Clutter.KEY_x), {
    sensitive: enabled,
    shortcut: "Ctrl+X",
  });
  addItem(entry, ctx.t("Copy"), send([Clutter.KEY_Control_L], Clutter.KEY_c), {
    sensitive: enabled,
    shortcut: "Ctrl+C",
  });
  addItem(entry, ctx.t("Paste"), send([Clutter.KEY_Control_L], Clutter.KEY_v), {
    sensitive: enabled,
    shortcut: "Ctrl+V",
  });
  addItem(entry, ctx.t("Select All"), send([Clutter.KEY_Control_L], Clutter.KEY_a), {
    sensitive: enabled,
    shortcut: "Ctrl+A",
  });
  addSeparator(entry);

  addItem(entry, ctx.t("Find"), send([Clutter.KEY_Control_L], Clutter.KEY_f), {
    sensitive: enabled,
    shortcut: "Ctrl+F",
  });
}

function buildViewMenu(entry: MenuEntry, ctx: MenuContext): void {
  const window = ctx.getFocusedWindow();
  const fullscreen = window?.is_fullscreen() ?? false;
  const maximized =
    window !== null ? window.maximized_horizontally && window.maximized_vertically : false;
  const above = window?.is_above() ?? false;

  addItem(
    entry,
    fullscreen ? ctx.t("Exit Fullscreen") : ctx.t("Enter Fullscreen"),
    () => {
      const current = ctx.getFocusedWindow();
      if (!current) return;
      if (current.is_fullscreen()) current.unmake_fullscreen();
      else current.make_fullscreen();
    },
    { sensitive: window !== null },
  );
  addItem(
    entry,
    maximized ? ctx.t("Restore") : ctx.t("Maximize"),
    () => {
      const current = ctx.getFocusedWindow();
      if (!current) return;
      if (current.maximized_horizontally && current.maximized_vertically) current.unmaximize();
      else current.maximize();
    },
    { sensitive: window !== null },
  );
  addItem(
    entry,
    above ? ctx.t("Unset Always on Top") : ctx.t("Always on Top"),
    () => {
      const current = ctx.getFocusedWindow();
      if (!current) return;
      if (current.is_above()) current.unmake_above();
      else current.make_above();
    },
    { sensitive: window !== null },
  );
}

function moveFocusedWindowToWorkspace(ctx: MenuContext, index: number): void {
  if (index < 0) return;

  const window = ctx.getFocusedWindow();
  const workspace = global.workspace_manager.get_workspace_by_index(index);
  if (!window || !workspace) return;

  window.change_workspace(workspace);
}

function moveFocusedWindowToNextMonitor(ctx: MenuContext): void {
  const window = ctx.getFocusedWindow();
  const monitorCount = global.display.get_n_monitors();
  if (!window || monitorCount < 2) return;

  window.move_to_monitor((window.get_monitor() + 1) % monitorCount);
}

function buildWindowMenu(entry: MenuEntry, ctx: MenuContext): void {
  const window = ctx.getFocusedWindow();
  const app = ctx.getFocusedApp();
  const workspace = global.workspace_manager.get_active_workspace();
  const workspaceIndex = workspace.index();
  const workspaceCount = global.workspace_manager.get_n_workspaces();
  const monitorCount = global.display.get_n_monitors();

  const appWindows = app?.get_windows() ?? [];
  if (appWindows.length > 0) {
    for (const candidate of appWindows) {
      const title = candidate.get_title()?.trim() || ctx.t("Untitled Window");
      addItem(
        entry,
        title,
        () => {
          try {
            candidate.unminimize();
            app?.activate_window(candidate, global.get_current_time());
          } catch (error) {
            console.warn(`macOS Menu Bar: could not activate window: ${error}`);
            try {
              candidate.activate(global.get_current_time());
            } catch (fallbackError) {
              console.warn(`macOS Menu Bar: window activation fallback failed: ${fallbackError}`);
            }
          }
        },
        {
          ornament: candidate === window ? PopupMenu.Ornament.DOT : PopupMenu.Ornament.NONE,
          ellipsize: true,
        },
      );
    }
    addSeparator(entry);
  }

  addItem(entry, ctx.t("Minimize"), () => ctx.getFocusedWindow()?.minimize(), {
    sensitive: window?.can_minimize() ?? false,
  });
  addSeparator(entry);

  addItem(
    entry,
    ctx.t("Move to Workspace Left"),
    () => {
      const active = global.workspace_manager.get_active_workspace();
      moveFocusedWindowToWorkspace(ctx, active.index() - 1);
    },
    { sensitive: window !== null && workspaceIndex > 0 },
  );
  addItem(
    entry,
    ctx.t("Move to Workspace Right"),
    () => {
      const active = global.workspace_manager.get_active_workspace();
      moveFocusedWindowToWorkspace(ctx, active.index() + 1);
    },
    { sensitive: window !== null && workspaceIndex < workspaceCount - 1 },
  );

  if (monitorCount > 1) {
    addSeparator(entry);
    addItem(entry, ctx.t("Move to Next Monitor"), () => moveFocusedWindowToNextMonitor(ctx), {
      sensitive: window !== null,
    });
  }

  addSeparator(entry);
  addItem(
    entry,
    ctx.t("Close Window"),
    () => ctx.getFocusedWindow()?.delete(global.get_current_time()),
    { sensitive: window !== null },
  );
}

function buildHelpMenu(entry: MenuEntry, ctx: MenuContext): void {
  addItem(entry, ctx.t("GNOME Help"), () => openHelp());
  addItem(entry, ctx.t("Keyboard Shortcuts"), () => openKeyboardShortcuts());
}

export function buildMenu(entry: MenuEntry, ctx: MenuContext): void {
  entry.signals.disconnectAll();
  entry.menu.removeAll();

  switch (entry.id) {
    case "app":
      buildAppMenu(entry, ctx);
      break;
    case "file":
      buildFileMenu(entry, ctx);
      break;
    case "edit":
      buildEditMenu(entry, ctx);
      break;
    case "view":
      buildViewMenu(entry, ctx);
      break;
    case "window":
      buildWindowMenu(entry, ctx);
      break;
    case "help":
      buildHelpMenu(entry, ctx);
      break;
  }
}
