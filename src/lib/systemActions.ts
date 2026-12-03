import Gio from "gi://Gio";
import GLib from "gi://GLib";
import Shell from "gi://Shell";

const SESSION_MANAGER = "org.gnome.SessionManager";
const SESSION_PATH = "/org/gnome/SessionManager";
const SCREENSAVER = "org.gnome.ScreenSaver";
const SCREENSAVER_PATH = "/org/gnome/ScreenSaver";

function callSessionManager(method: string): void {
  Gio.DBus.session.call(
    SESSION_MANAGER,
    SESSION_PATH,
    SESSION_MANAGER,
    method,
    new GLib.Variant("(u)", [1]),
    null,
    Gio.DBusCallFlags.NONE,
    -1,
    null,
    null,
  );
}

function launchDesktopFile(desktopId: string): boolean {
  const app = Shell.AppSystem.get_default().lookup_app(desktopId);
  if (!app) return false;
  app.activate();
  return true;
}

export function lockScreen(): void {
  Gio.DBus.session.call(
    SCREENSAVER,
    SCREENSAVER_PATH,
    SCREENSAVER,
    "Lock",
    null,
    null,
    Gio.DBusCallFlags.NONE,
    -1,
    null,
    null,
  );
}

export function logOut(): void {
  callSessionManager("Logout");
}

export function restart(): void {
  callSessionManager("Reboot");
}

export function powerOff(): void {
  callSessionManager("Shutdown");
}

export function openSettings(): void {
  if (launchDesktopFile("org.gnome.Settings.desktop")) return;
  launchDesktopFile("gnome-control-center.desktop");
}

export function openExtensions(): void {
  if (launchDesktopFile("org.gnome.Shell.Extensions.desktop")) return;
  if (launchDesktopFile("org.gnome.Extensions.desktop")) return;
  launchDesktopFile("gnome-extensions-app.desktop");
}

export function openHelp(): void {
  Gio.AppInfo.launch_default_for_uri("help:gnome-help", null);
}

export function openKeyboardShortcuts(): void {
  Gio.AppInfo.launch_default_for_uri("help:gnome-help/shell-keyboard-shortcuts", null);
}
