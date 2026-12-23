<p align="center">
  <img src="assets/MacOSMenuBar-logo.png" alt="MacOS Menu Bar logo" width="180">
</p>

<h1 align="center">MacOS Menu Bar for GNOME Shell</h1>

<p align="center">
  A macOS-style application menu bar and status area extension for GNOME Shell 51, with automatic distribution logo detection or custom image upload, dynamic application menus, GNOME-aware clock and status indicators, and light/dark/adaptive panel theming.
</p>

## What Makes It Different

- **Automatic Distro Logo or Custom Image Upload** — Detects your Linux distribution from `/etc/os-release`, supports icon-theme overrides, and lets you upload a custom image (PNG, SVG, etc.) from Preferences. Uploads are copied asynchronously to the extension's user data directory and previewed in the preferences window.
- **Full macOS Top Bar Layout (Left + Right)** — Transforms both sides of the GNOME top panel: left-aligned application menus and a right-aligned status area with Battery/System, Wi-Fi, Spotlight-style Search, a custom-drawn Control Center icon, and a macOS-formatted clock.
- **App-Aware Menus Without Patches** — Uses GNOME Shell and Mutter APIs to adapt menus to the focused application: `.desktop` actions in the App menu, application windows in the Window menu, and virtual-keyboard shortcuts in the Edit menu. No GTK/Qt global menu patches or external daemons are required.
- **Adaptive Light/Dark Appearance** — Computes relative luminance from a custom background color, follows GNOME's `color-scheme` in Auto mode, or forces Light/Dark palettes. The panel, menus, labels, and Cairo-drawn Control Center icon all follow the active palette.
- **GNOME-Aware Clock and Status Area** — The clock respects GNOME's `clock-format`, `clock-show-seconds`, `clock-show-date`, and `clock-show-weekday` settings and only refreshes once per minute when seconds are hidden. The Battery indicator follows GNOME's Show Battery Percentage setting, while Search and Control Center reflect their active state.
- **Complete Restoration on Disable** — Reparented Shell actors are restored to their original parents and positions; hidden indicators (Quick Settings, keyboard/language, Activities, original clock) are restored using their latest natural visibility; panel styles/classes, signals, timers, and extension-owned actors are cleaned up when the extension is disabled.

## Screenshots

### Default Top Bar (Auto-Detected Distro Logo)

Automatically detects your Linux distribution logo from `/etc/os-release` and pairs it with the focused application name, dynamic menu bar, and macOS-style right status area.

![Default Top Bar with Auto-Detected Distro Logo](assets/MacOSMenuBar-Default.png)

### Custom Icon & Focused Application

Upload any custom image in Preferences to replace the distribution logo while dynamically displaying the currently focused application.

![Custom Icon and Focused Application](assets/MacOSMenuBar%20-%20Custom%20Icon.png)

### Full macOS Desktop Experience

Combine **MacOS Menu Bar** with [**MacOSDock**](#you-might-also-like-macosdock) for a cohesive GNOME Shell desktop layout.

![MacOS Menu Bar and MacOS Dock Combo](assets/MacOSMenuBar%20and%20MacOSDock%20-%20Combo.png)

## You Might Also Like: MacOSDock

**MacOSDock** is a separate extension, also developed by [vinnytherobot](https://github.com/vinnytherobot). It brings a macOS-style dock with magnification and animations to GNOME Shell. If you enjoy MacOS Menu Bar, you may like it too.

MacOSDock is installed independently and is not required to use MacOS Menu Bar.

- **Install from GNOME Shell Extensions:** [MacOS Dock](https://extensions.gnome.org/extension/10719/macos-dock/)
- **Source code on GitHub:** [vinnytherobot/MacOSDock](https://github.com/vinnytherobot/MacOSDock)

## Features

- **Identity & Custom Icon**
  - Automatic Linux distribution logo detection (`/etc/os-release`)
  - Choice between **Default (Distribution)** (with optional icon-theme override) and a **Custom image** copied from a file picker
  - Displays the currently focused application name (or `Desktop` when no window is focused), ellipsized when long
  - Independent **Show application menu** toggle; when both logo and app name are hidden, an accessible menu icon keeps the application/system menu reachable
- **Dynamic Application Menus**
  - **App Menu**: application-specific `.desktop` actions and New Window, Quit focused app, System Settings, Extensions, Lock Screen, Log Out, Restart, Power Off
  - **File**: New Window, Close Window, Quit application
  - **Edit**: Undo, Redo, Cut, Copy, Paste, Select All, Find, with shortcut hints and accessible labels (using Clutter virtual keyboard injection)
  - **View**: Enter/Exit Fullscreen, Maximize/Restore, Always on Top/Unset Always on Top
  - **Window**: Application windows at the top (focused window marked), Minimize, Move to Workspace Left/Right, Move to Next Monitor (multi-monitor), Close Window
  - **Help**: GNOME Help and Keyboard Shortcuts
- **macOS-style Right Status Area**
  - Battery/System and Wi-Fi buttons that open Quick Settings, with accessible battery percentage text following GNOME's Show Battery Percentage setting
  - Spotlight-style Search button that toggles GNOME Overview search and reflects its active state
  - Custom-drawn HiDPI-aware Control Center icon for Quick Settings that reflects its open state
  - Clock formatted like macOS, respecting GNOME's clock format, seconds, date, and weekday preferences
  - Hides GNOME's keyboard/language indicator, Activities button (optional), and non-privacy Quick Settings indicators while keeping privacy indicators visible
- **Appearance & Preferences**
  - Pages for **Bar**, **Menus**, **Status**, and **Appearance**, with preferences search enabled
  - Theme modes: `custom` (uses background color and luminance-derived text), `auto` (follows GNOME color scheme), `light`, and `dark`
  - Color picker with validated hex display, opacity (`0–100%`), font size (`9–18px`), and icon size (`12–28px`)
  - Custom icon preview, asynchronous copy with cleanup, and per-section Reset buttons
- **Internationalization**
  - Gettext domain `macos-menu-bar` with a Brazilian Portuguese catalog (`po/pt_BR.po` → `locale/pt_BR/LC_MESSAGES/macos-menu-bar.mo`); other locales fall back to English

## Compatibility

- GNOME Shell 51
- Tested on Fedora with GNOME Shell 51

## Limitations

- The extension does not patch GTK/Qt applications or require external daemons; menus are provided by GNOME Shell and the focused application's APIs.
- Edit menu shortcuts depend on Clutter's virtual input device. Some sessions (notably X11) may not expose a virtual keyboard device; in that case Edit shortcut items are disabled gracefully and a warning is logged once.
- Quick Settings and date menu integration uses carefully guarded, feature-detected GNOME Shell internals for GNOME Shell 51. If a future Shell version changes those internals, the affected status integration may be skipped while the rest of the menu bar continues to function. A Shell restart is required after updating the extension.
- Displayed window titles and app actions depend on what the focused application and `Shell.App` expose; window-backed apps may not provide `.desktop` actions.
- Only Brazilian Portuguese translations are currently included; untranslated strings fall back to English. Long app/window names are ellipsized.

## Installation

### From Source

```bash
git clone https://github.com/vinnytherobot/MacOSMenuBar.git
cd MacOSMenuBar
make install
```

Requirements: Node.js 20+, npm, `glib-compile-schemas`, `msgfmt` (gettext), and `zip`.

The extension will be installed to `~/.local/share/gnome-shell/extensions/macos-menu-bar@vinnytherobot.github.io/`.

### Restart GNOME Shell

- **X11**: Press `Alt+F2`, type `r`, and press Enter
- **Wayland**: Log out and log back in

### Enable the Extension

```bash
gnome-extensions enable macos-menu-bar@vinnytherobot.github.io
```

## Configuration

Access the extension preferences through the GNOME Extensions app or:

```bash
gnome-extensions prefs macos-menu-bar@vinnytherobot.github.io
```

### Settings

| Setting | Key | Description | Default |
| --- | --- | --- | --- |
| Show distribution logo | `show-distro-icon` | Display the detected Linux distribution logo in the bar | Enabled |
| Icon source | `distro-icon-mode` | Choose between the detected distribution logo or a custom image | `default` |
| Custom icon | `distro-icon-custom-path` | Path to the copied custom image (when Icon source is Custom) | `""` |
| Icon override | `distro-icon-override` | Icon theme name to try before the detected logo (empty for auto-detection) | `""` |
| Show application name | `show-app-name` | Display the focused application name next to the logo | Enabled |
| Show application menu | `show-app-menu` | Keep the application and system menu accessible in the bar | Enabled |
| Hide Activities button | `hide-activities` | Hide GNOME's workspace indicator from the top bar | Enabled |
| Show File menu | `show-file-menu` | Show the File menu | Enabled |
| Show Edit menu | `show-edit-menu` | Show the Edit menu | Enabled |
| Show View menu | `show-view-menu` | Show the View menu | Enabled |
| Show Window menu | `show-window-menu` | Show the Window menu | Enabled |
| Show Help menu | `show-help-menu` | Show the Help menu | Enabled |
| Background color | `menu-bar-background-color` | Hex color used by the Custom theme (`#rrggbb` or `#rgb`) | `#1c1c1e` |
| Background opacity | `menu-bar-opacity` | Top bar background opacity (`0–100%`) | `80` |
| Theme | `menu-bar-theme` | `custom`, `auto` (follows GNOME color scheme), `light`, or `dark` | `custom` |
| Font size | `menu-bar-font-size` | Font size in pixels for menu bar labels (`9–18px`) | `13` |
| Icon size | `menu-bar-icon-size` | Distribution logo and status icon size in pixels (`12–28px`) | `16` |

## Development

### Prerequisites

- Node.js 20+
- npm
- GLib development tools (`glib-compile-schemas`)
- Gettext tools (`xgettext`, `msgfmt`)
- `zip` / `unzip` for packaging validation

### Build, Lint and Test

```bash
npm ci
npm run build       # TypeScript compilation only
npm run lint        # Biome lint/format check (src and tests)
npm test            # node:test unit tests compiled via tsconfig.test.json
make build          # TypeScript + compiled schema + compiled locale in dist/
make zip            # builds and validates the installable extension zip
```

Useful validation commands:

```bash
npm run validate:release
npm run validate:package -- macos-menu-bar@vinnytherobot.github.io.v1.0.0.zip
make clean
```

### Versioning

`package.json` follows SemVer (`MAJOR.MINOR.PATCH`). `metadata.json` `version` is an integer that must equal the major version of `package.json` (for example, package `1.4.2` ↔ metadata `1`, as required by GNOME Extensions). Release tags use `v<package.json version>`; `npm run validate:release`, `make zip` and the release workflow enforce these rules.

### Project Structure

```text
src/
  extension.ts            # Extension enable/disable lifecycle
  prefs.ts                # Adwaita/GTK4 preferences UI
  lib/
    menuBar.ts            # Orchestrator: panel buttons, appearance, context refresh
    menus.ts              # App/File/Edit/View/Window/Help menu builders
    statusArea.ts         # macOS-style status area, Activities and Quick Settings integration
    macClock.ts           # GNOME-aware macOS clock and date menu relocation
    shellInternals.ts     # Feature-detected typed access to GNOME Shell 51 internals
    appearance.ts         # Pure theme, color and contrast calculations
    clock.ts              # Pure clock formatting and minute/second aligned delays
    visibility.ts         # VisibilityGuard for safe hide/restore of Shell actors
    keyboard.ts           # Lazy Clutter virtual keyboard shortcut injector
    systemActions.ts      # Session, lock, help and desktop app actions
    distro.ts             # /etc/os-release reader
    distroData.ts         # Pure distribution logo candidate resolution
    signalManager.ts      # GObject signal tracking and bulk disconnection
tests/                    # Unit tests using node:test
po/                       # Gettext catalog (pt_BR.po) and template
schemas/                  # GSettings schema XML
scripts/                  # Release and package validation scripts
```

### Translations

Visible strings use the extension's gettext function with the `macos-menu-bar` domain. To update the template and Brazilian Portuguese catalog:

```bash
xgettext --from-code=UTF-8 --language=JavaScript \
  --keyword=_ --keyword=gettext --keyword=t --keyword=_gettext \
  -o po/macos-menu-bar.pot src/extension.ts src/prefs.ts src/lib/*.ts
# Update msgstr entries in po/pt_BR.po, then compile:
msgfmt --check -o /tmp/macos-menu-bar.mo po/pt_BR.po
```

`make build` compiles catalogs into `dist/locale/` and packages them at `locale/<lang>/LC_MESSAGES/macos-menu-bar.mo`. To add a language, create `po/<lang>.po`; the Makefile compiles all `po/*.po` files automatically.

## License

This project is licensed under the MIT License — see the [LICENSE](LICENSE) file for details.
