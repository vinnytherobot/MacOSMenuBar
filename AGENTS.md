# AGENTS.md — MacOS Menu Bar

## 1. Purpose and Scope

This document defines the mandatory engineering standards, architectural constraints, GNOME Shell compatibility requirements, and review procedures for all AI agents and human contributors working on MacOS Menu Bar.

MacOS Menu Bar is a GNOME Shell extension written in TypeScript that provides a macOS-inspired top menu bar and status area. It targets GNOME Shell 51 (as declared in `metadata.json`).

**Every change must prioritize stability, maintainability, compatibility, resource safety, and consistency with GNOME development standards.**

Agents must not treat a task as complete merely because the requested feature appears to work. Every modification must be reviewed for correctness, architectural consistency, regressions, cleanup behavior, and compliance with the official GNOME Extension Review Guidelines.

### Mandatory principles

1. Read and understand the existing implementation before changing it.
2. Follow the official GNOME Extension Review Guidelines and GNOME Extension Best Practices.
3. Preserve the existing architecture unless a justified architectural change is necessary.
4. Prefer public, documented APIs over private GNOME Shell internals; whenever touching Shell internals (e.g., `Main.panel.statusArea.quickSettings` or `dateMenu`), guarantee full, lossless restoration in `disable()`.
5. Give every resource (signals, timers, actors, styles, virtual devices) a clearly defined owner and cleanup path.
6. Review the complete change set after every modification.
7. Validate changes with `npm run build`, `npm run lint`, and `make build`.
8. Never claim that a test or validation passed unless it was actually executed successfully.
9. Never introduce speculative APIs, unnecessary abstractions, silent error handling, or unrelated refactoring.
10. When requirements conflict with GNOME standards, stop and explain the conflict before introducing an unsafe implementation.

---

## 2. Official Documentation and Source of Truth

- GNOME Shell Extensions Review Guidelines: <https://gjs.guide/extensions/review-guidelines/review-guidelines.html>
- GNOME Extension Best Practices: <https://gjs.guide/extensions/review-guidelines/best-practices.html>
- GNOME Shell Extension Development Guide: <https://gjs.guide/extensions/>
- GNOME Shell 45 Porting Guide: <https://gjs.guide/extensions/upgrading/gnome-shell-45.html>
- GNOME Shell Extension Preferences: <https://gjs.guide/extensions/development/preferences.html>
- GNOME Human Interface Guidelines: <https://developer.gnome.org/hig/>

---

## 3. Project Architecture

```text
src/
  extension.ts            # Extension entry point and lifecycle
  prefs.ts                # Adwaita/GTK4 preferences UI (runs in prefs process)
  lib/
    menuBar.ts            # Menu bar buttons, menus, panel styling, macOS status area
    distro.ts             # /etc/os-release parsing and distro logo candidate resolution
    keyboard.ts           # Virtual Clutter keyboard for Edit menu shortcuts
    signalManager.ts      # GObject signal connection tracking and bulk disconnection
    systemActions.ts      # System settings, extensions, help, lock/logout/reboot/poweroff
schemas/
  org.gnome.shell.extensions.macosmenubar.gschema.xml
stylesheet.css            # Top panel and popup menu styling
```

### 3.1 Module responsibilities

- **`extension.ts`**: Owns the top-level `enable()` / `disable()` lifecycle. Creates `MenuBar` on `enable()` and calls `disable()` then clears the reference on `disable()`.
- **`prefs.ts`**: Uses GTK4/Adwaita (`Adw`, `Gtk`). Must never import GNOME Shell UI modules (`resource:///org/gnome/shell/...`). Disconnects all signals on `close-request`.
- **`lib/menuBar.ts`**: Coordinates panel buttons (`app`, `file`, `edit`, `view`, `window`, `help`), dynamic menu rebuilding on focus change, panel theming, Activities hiding, and the macOS-style right status area (`quickSettings` indicator reparenting, `dateMenu` clock relocation, keyboard indicator hiding). Everything modified in `Main.panel` must be restored on `disable()`.
- **`lib/signalManager.ts`**: Tracks GObject signal IDs per owner and disconnects all of them cleanly during teardown.
- **`lib/keyboard.ts`**: Owns the virtual `Clutter.InputDevice` lifecycle (`start()` / `stop()`).
- **`lib/distro.ts`**: Reads `/etc/os-release` synchronously/safely and maps distribution IDs to icon theme candidates.
- **`lib/systemActions.ts`**: Wraps GNOME `SystemActions` and desktop app launches for system menu items.

---

## 4. Coding, Lifecycle, and Style Rules

1. **Cleanup on `disable()`**:
   - Disconnect all `SignalManager` instances (`this._signals`, `this._statusSignals`, per-entry `entry.signals`).
   - Remove all `GLib.source_remove(...)` timers/idles (`_refreshSourceId`, `_panelStyleGuardSourceId`, `_statusAreaTimerId`, `_clockSourceId`).
   - Destroy all created `PanelMenu.Button`s and `St.DrawingArea`s, and restore reparented Shell actors (`_networkIndicator`, `_systemIndicator`, `_dateMenu` children and container, `_keyboardIndicator`, `_activities`) to their original parents, indices, visibility, and style classes.
   - Restore `Main.panel` style and style classes.
2. **TypeScript & Biome**:
   - Strict TypeScript (`"strict": true` in `tsconfig.json`). Avoid `any`.
   - Keep code compliant with `biome.json` (`npm run lint` must pass with 0 errors and 0 warnings).
   - Keep CSS selectors scoped to `#panel .macos-menubar-*` or `.macos-menubar-*` so unrelated Shell elements are not affected.
3. **Schemas**:
   - Any change to `schemas/org.gnome.shell.extensions.macosmenubar.gschema.xml` requires running `glib-compile-schemas schemas/` (or `make build`).
