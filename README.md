<h1 align="center">MacOS Menu Bar for GNOME Shell</h1>

<p align="center">
  A macOS-style application menu bar and status area extension for GNOME Shell, featuring automatic distribution logo detection or custom image upload, dynamic application menus, and a macOS-inspired right status bar.
</p>

## What Makes It Different

- **Automatic Distro Logo or Custom Image Upload** — Detects your Linux distribution from `/etc/os-release` out of the box, supports icon-theme overrides, and lets you upload any custom image (PNG, SVG, etc.) directly from Preferences.
- **Full macOS Top Bar Layout (Left + Right)** — Transforms both sides of the GNOME top panel: left-aligned app menu bar and a right-aligned status area with Battery/System, Wi-Fi, Spotlight Search toggle, a custom-drawn Control Center icon, and a macOS-formatted date/time clock.
- **Universal App Support Without Patches** — Dynamically adapts menus to the focused window using native GNOME Shell/Mutter APIs and Clutter virtual keyboard injection—no GTK/Qt global menu patches or external daemons required.
- **Adaptive Light/Dark Contrast** — Computes relative luminance from your configured panel color and automatically adjusts text colors, text shadows, hover states, and custom Cairo-drawn icons.
- **Zero-Trace GNOME Restoration** — Every reparented panel actor, hidden indicator, signal, timer, and panel style is tracked and cleanly restored to its original position and state when the extension is disabled.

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
  - Choice between **Default (Distribution)** (with optional icon-theme override) and **Custom image** upload via file picker
  - Displays the currently focused application name (or `Desktop` when no window is focused)
- **Dynamic Application Menus**
  - **App Menu**: New Window, Quit focused app, System Settings, Extensions, Lock Screen, Log Out, Restart, Power Off
  - **File**: New Window, Close Window, Quit application
  - **Edit**: Select All, Cut, Copy, Paste (via Clutter virtual keyboard)
  - **View**: Enter/Exit Fullscreen, Maximize/Restore, Always on Top
  - **Window**: Minimize, Move to Workspace Left/Right, Move to Next Monitor, Close Window
  - **Help**: GNOME Help and Keyboard Shortcuts
- **macOS-style Right Status Area**
  - Separated Battery/System and Wi-Fi indicators with clean toggle behavior (click to open, click again to close)
  - Spotlight-style Search icon that toggles the GNOME Overview search
  - Custom-drawn Control Center icon for Quick Settings with clean toggle behavior
  - Right-aligned clock formatted like macOS (`Tue Apr 1  9:41 AM` or 24h based on GNOME's `clock-format`)
  - Automatically hides GNOME's keyboard/language indicator and non-privacy Quick Settings clutter
- **Customization & Integration**
  - Toggle visibility of the logo, app name, Activities button, and each individual menu (`File`, `Edit`, `View`, `Window`, `Help`)
  - Configurable background hex color, opacity (`0–100%`), and font size (`9–18px`)

## Compatibility

- GNOME Shell 51
- Tested on Fedora with GNOME Shell 51

## Installation

### From Source

```bash
git clone https://github.com/vinnytherobot/MacOSMenuBar.git
cd MacOSMenuBar
make install
```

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

| Setting                  | Description                                               | Default   |
| ------------------------ | --------------------------------------------------------- | --------- |
| Show distribution logo   | Display detected Linux distribution logo                  | Enabled   |
| Icon source              | Choose between detected distribution logo or custom image | `Default` |
| Custom icon              | Uploaded custom image file (when Icon source is Custom)   | `""`      |
| Icon override            | Custom icon theme name (empty for auto-detection)         | `""`      |
| Show application name    | Display focused application name next to the logo         | Enabled   |
| Show File menu           | Display the File menu in the bar                          | Enabled   |
| Show Edit menu           | Display the Edit menu in the bar                          | Enabled   |
| Show View menu           | Display the View menu in the bar                          | Enabled   |
| Show Window menu         | Display the Window menu in the bar                        | Enabled   |
| Show Help menu           | Display the Help menu in the bar                          | Enabled   |
| Hide Activities button   | Hide GNOME's workspace indicator from the top bar         | Enabled   |
| Background colour        | Hex color used for the top panel background               | `#1c1c1e` |
| Background opacity       | Top panel background opacity percentage (`0–100%`)        | `80`      |
| Font size                | Font size in pixels for menu bar labels (`9–18px`)        | `13`      |

## Development

### Prerequisites

- Node.js 20+
- TypeScript 5+
- GLib development tools (`glib-compile-schemas`)
- Biome (installed via `npm ci`)

### Build & Lint

```bash
npm install
npm run build
npm run lint
make build
```

### Package for Distribution

```bash
make zip
```

## License

This project is licensed under the MIT License — see the [LICENSE](LICENSE) file for details.