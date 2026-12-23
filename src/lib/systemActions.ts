import Gio from "gi://Gio";
import GLib from "gi://GLib";
import Shell from "gi://Shell";

const SESSION_MANAGER = "org.gnome.SessionManager";
const SESSION_PATH = "/org/gnome/SessionManager";
const SCREENSAVER = "org.gnome.ScreenSaver";
const SCREENSAVER_PATH = "/org/gnome/ScreenSaver";

function reportFailure(action: string, error: unknown): void {
  console.warn(`macOS Menu Bar: ${action} failed: ${error}`);
}

function callSessionManager(method: string, parameters: GLib.Variant | null, action: string): void {
  try {
    Gio.DBus.session.call(
      SESSION_MANAGER,
      SESSION_PATH,
      SESSION_MANAGER,
      method,
      parameters,
      null,
      Gio.DBusCallFlags.NONE,
      -1,
      null,
      (connection, result) => {
        if (!connection) {
          reportFailure(action, "no D-Bus connection");
          return;
        }
        try {
          connection.call_finish(result);
        } catch (error) {
          reportFailure(action, error);
        }
      },
    );
  } catch (error) {
    reportFailure(action, error);
  }
}

function callScreenSaver(method: string): void {
  try {
    Gio.DBus.session.call(
      SCREENSAVER,
      SCREENSAVER_PATH,
      SCREENSAVER,
      method,
      null,
      null,
      Gio.DBusCallFlags.NONE,
      -1,
      null,
      (connection, result) => {
        if (!connection) {
          reportFailure("Lock screen", "no D-Bus connection");
          return;
        }
        try {
          connection.call_finish(result);
        } catch (error) {
          reportFailure("Lock screen", error);
        }
      },
    );
  } catch (error) {
    reportFailure("Lock screen", error);
  }
}

function launchDesktopFile(desktopId: string): boolean {
  try {
    const app = Shell.AppSystem.get_default().lookup_app(desktopId);
    if (!app) return false;
    app.activate();
    return true;
  } catch (error) {
    reportFailure(`launch ${desktopId}`, error);
    return false;
  }
}

function launchUri(uri: string, action: string): void {
  try {
    Gio.AppInfo.launch_default_for_uri_async(uri, null, null, (_source, result) => {
      try {
        Gio.AppInfo.launch_default_for_uri_finish(result);
      } catch (error) {
        reportFailure(action, error);
      }
    });
  } catch (error) {
    reportFailure(action, error);
  }
}

export function lockScreen(): void {
  callScreenSaver("Lock");
}

export function logOut(): void {
  // org.gnome.SessionManager.Logout(u mode): 0 = normal logout with confirmation.
  callSessionManager("Logout", new GLib.Variant("(u)", [0]), "Log out");
}

export function restart(): void {
  // org.gnome.SessionManager.Reboot() takes no arguments.
  callSessionManager("Reboot", null, "Restart");
}

export function powerOff(): void {
  // org.gnome.SessionManager.Shutdown() takes no arguments.
  callSessionManager("Shutdown", null, "Power off");
}

export function openSettings(): void {
  if (launchDesktopFile("org.gnome.Settings.desktop")) return;
  if (launchDesktopFile("gnome-control-center.desktop")) return;
  launchUri("settings://", "Open Settings");
}

export function openExtensions(): void {
  if (launchDesktopFile("org.gnome.Shell.Extensions.desktop")) return;
  if (launchDesktopFile("org.gnome.Extensions.desktop")) return;
  launchDesktopFile("gnome-extensions-app.desktop");
}

export function openHelp(): void {
  launchUri("help:gnome-help", "Open GNOME Help");
}

export function openKeyboardShortcuts(): void {
  launchUri("help:gnome-help/shell-keyboard-shortcuts", "Open keyboard shortcuts");
}
