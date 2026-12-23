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
    menuBar.ts            # Orchestrator: panel buttons, appearance, context refresh, lifecycle
    menus.ts              # App/File/Edit/View/Window/Help menu builders
    statusArea.ts         # Right status area, Activities and Quick Settings integration
    macClock.ts           # GNOME-aware macOS clock and date menu relocation
    shellInternals.ts     # Feature-detected typed adapter for GNOME Shell 51 internals
    appearance.ts         # Pure theme, color, contrast and inline style calculations
    clock.ts              # Pure clock formatting and minute/second aligned delays
    visibility.ts         # VisibilityGuard for safe hide/restore of Shell actors
    keyboard.ts           # Lazy virtual Clutter keyboard shortcut injector
    distro.ts             # /etc/os-release reader
    distroData.ts         # Pure distribution logo candidate resolution
    signalManager.ts      # GObject signal connection tracking and bulk disconnection
    systemActions.ts      # Session, lock, settings, extensions, help and URI actions
tests/                    # Unit tests (node:test, compiled via tsconfig.test.json)
po/                       # Gettext template and pt_BR.po catalog
scripts/                  # Release and package validation scripts
schemas/
  org.gnome.shell.extensions.macosmenubar.gschema.xml
stylesheet.css            # Top panel and popup menu styling
```

### 3.1 Module responsibilities

- **`extension.ts`**: Owns the top-level `enable()` / `disable()` lifecycle. Creates `MenuBar` on `enable()` and calls `disable()` then clears the reference on `disable()`.
- **`prefs.ts`**: Uses GTK4/Adwaita (`Adw`, `Gtk`). Must never import GNOME Shell UI modules (`resource:///org/gnome/shell/...`). Creates pages (Bar, Menus, Status, Appearance), binds settings with real `Gio.SettingsBindFlags`, copies custom icons asynchronously, previews them, offers per-section resets, and disconnects all signals on `close-request`.
- **`lib/menuBar.ts`**: Orchestrator for panel buttons (`app`, `file`, `edit`, `view`, `window`, `help`), debounced context refresh (app label updated; only open menus rebuilt), menu theming, panel styling and lifecycle. Delegates status area and clock work to their modules. Everything modified in `Main.panel` must be restored on `disable()`.
- **`lib/menus.ts`**: Builds menus on demand from the focused app/window context: `.desktop` actions, window lists with ellipsize/ornament, Edit shortcuts (Undo/Redo/Cut/Copy/Paste/Select All/Find) with shortcut hints and accessible names.
- **`lib/statusArea.ts`**: Owns the macOS-style right status area: Battery/Wi-Fi/Search buttons, custom Cairo Control Center icon, Quick Settings indicator reparenting/hiding, keyboard indicator hiding and Activities guard. Retries Quick Settings readiness safely and restores original parents, indices, reactive state, icon sizes and style classes in `destroy()`.
- **`lib/macClock.ts`**: Hides the original `_clockDisplay` with `VisibilityGuard`, inserts the macOS-formatted label in `clock-display-box`, optionally relocates the date menu container to the right status box (restoring original parent/index), and schedules minute- or second-aligned updates while respecting `org.gnome.desktop.interface` clock settings.
- **`lib/shellInternals.ts`**: Typed, feature-detected access to the minimal GNOME Shell 51 internals used (Quick Settings indicators, date menu clock, keyboard and Activities). Missing fields must degrade gracefully, never throw.
- **`lib/appearance.ts`**: Pure theme/luminance/contrast calculation and inline panel style helpers. `MenuBarTheme` supports `custom`, `auto`, `light`, `dark`; `auto` follows `org.gnome.desktop.interface` `color-scheme`.
- **`lib/clock.ts`**: Pure clock format construction, formatting delegation and minute/second aligned delay calculation.
- **`lib/visibility.ts`**: `VisibilityGuard` tracks an actor's natural visibility baseline through `notify::visible`, suppresses Shell changes while hidden, and restores the latest desired state on `restore()`.
- **`lib/keyboard.ts`**: Lazy virtual `Clutter.InputDevice` lifecycle (`start()` / `sendShortcut()` / `stop()`). Device is created only when needed, failures are handled once with a warning, and the instance is not reused after `stop()`.
- **`lib/distro.ts`**: Reads `/etc/os-release` safely via `GLib.get_os_info` and delegates parsing to `distroData.ts` (pure, tested).
- **`lib/systemActions.ts`**: D-Bus session manager/screen saver calls with error callbacks (`Logout(u)` receives `0`; `Reboot()`/`Shutdown()` take no arguments), desktop app launches and async URI launches with error logging.
- **`lib/signalManager.ts`**: Tracks GObject signal IDs per owner and disconnects all of them cleanly during teardown.

### 3.2 Packaging, validation and i18n

- `make build` compiles TypeScript into `dist/`, compiles the GSettings schema into `dist/schemas/`, and compiles `po/*.po` into `dist/locale/<lang>/LC_MESSAGES/macos-menu-bar.mo` with `msgfmt --check`.
- `make zip` packages the extension (JS, schemas, locale, metadata, stylesheet) and validates it with `scripts/validate-package.mjs`.
- `scripts/validate-release.mjs` verifies `package.json` SemVer, `metadata.json` version (major equals `package.json` major), required metadata fields (`uuid`, `settings-schema`, `gettext-domain`, `shell-version` includes 51), schema file existence and optional release tag matching `v<package.json version>`.
- `po/pt_BR.po` and `po/macos-menu-bar.pot` are versioned; visible strings must go through the extension's gettext functions (`gettext`, `t`, `_gettext`).

### 3.3 Validation commands

- Required local checks: `npm run build`, `npm run lint`, `npm test`, `make build`.
- Packaging checks: `make zip` (runs release + package validation).
- CI workflows live in `.github/workflows/ci.yml` and `.github/workflows/release.yml`.

---

## 4. Coding, Lifecycle, and Style Rules

1. **Cleanup on `disable()`**:
   - Disconnect all `SignalManager` instances (`MenuBar._signals`, `MacClock._signals`, `MacStatusArea._signals`, per-entry `entry.signals`, `prefs._signals`).
   - Remove all timers/idles (`_refreshSourceId`, `_panelStyleGuardSourceId` in `menuBar.ts`; `_sourceId` in `macClock.ts`; `_retrySourceId` in `statusArea.ts`).
   - Destroy all created `PanelMenu.Button`s and `St.DrawingArea`s.
   - Restore `VisibilityGuard`s (Quick Settings indicators, keyboard indicator, Activities, original `_clockDisplay`) to their latest baseline; restore reparented `_network`/`_system` indicators to original indices, reactive state and icon sizes; restore `dateMenu.container` to original parent/index; restore modified accessible names/roles/style classes; restore `Main.panel` style and style classes.
2. **TypeScript & Biome**:
   - Strict TypeScript (`"strict": true` in `tsconfig.json`). Avoid `any`.
   - Keep code compliant with `biome.json` (`npm run lint` must pass with 0 errors and 0 warnings). Tests live in `tests/` and are linted too.
   - Keep CSS selectors scoped to `#panel .macos-menubar-*` or `.macos-menubar-*` so unrelated Shell elements are not affected.
3. **Schemas**:
   - Any change to `schemas/org.gnome.shell.extensions.macosmenubar.gschema.xml` requires running `glib-compile-schemas` (via `make build`). Numeric bounds and enum values must be declared with `<range>`/`<choices>` and validated in code.
4. **Tests and packaging**:
   - Pure logic (`appearance.ts`, `clock.ts`, `visibility.ts`, `distroData.ts`) must stay free of GI imports and be covered by `node:test` tests.
   - Update `po/pt_BR.po` when adding or changing visible strings; validate with `make build`.
   - Release/package scripts must pass; never disable required package checks.
