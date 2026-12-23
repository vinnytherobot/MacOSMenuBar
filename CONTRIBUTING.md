# Contributing to MacOS Menu Bar

Thank you for considering contributing to MacOS Menu Bar. This document provides guidelines and instructions for contributing.

## Code of Conduct

By participating in this project, you agree to maintain a respectful and inclusive environment for everyone. See [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md).

## How to Contribute

### Reporting Bugs

1. Check existing issues to avoid duplicates
2. Open a new issue with a clear title and description
3. Include your GNOME Shell version and distribution
4. Provide steps to reproduce the issue

### Suggesting Features

1. Open an issue with the "feature request" label
2. Describe the feature and its use case
3. Explain how it aligns with the project's goals

### Submitting Changes

1. Fork the repository
2. Create a feature branch from `main`
3. Make your changes following the coding standards
4. Test your changes thoroughly
5. Fill out the pull request template completely
6. Submit a pull request

## Development Setup

Requirements: Node.js 20+, npm, `glib-compile-schemas`, gettext (`xgettext`, `msgfmt`), and `zip`/`unzip`.

```bash
git clone https://github.com/vinnytherobot/MacOSMenuBar.git
cd MacOSMenuBar
npm ci
npm run build
npm run lint
npm test
make build
```

## Project Structure

- `src/extension.ts` — extension lifecycle (`enable()` / `disable()`)
- `src/prefs.ts` — GTK4/Adwaita preferences UI
- `src/lib/menuBar.ts` — orchestrator for panel buttons, appearance and context refresh
- `src/lib/menus.ts` — App/File/Edit/View/Window/Help menu builders
- `src/lib/statusArea.ts` — right status area, Activities hiding and Quick Settings integration
- `src/lib/macClock.ts` — macOS clock and date menu relocation
- `src/lib/shellInternals.ts` — typed, feature-detected access to GNOME Shell 51 internals
- `src/lib/appearance.ts`, `clock.ts`, `visibility.ts`, `distroData.ts`, `distro.ts` — shared and pure logic
- `src/lib/keyboard.ts`, `systemActions.ts`, `signalManager.ts` — keyboard injection, session actions and signal cleanup
- `tests/` — unit tests using `node:test`

## Coding Standards

- Use TypeScript with strict type checking
- Follow the Biome formatting and lint rules (`npm run lint`)
- Keep GNOME Shell internals isolated in `shellInternals.ts` (or feature-detected locally) and always restore modified Shell actors/styles/signals in `disable()`
- Give every timer, signal, actor, style class and reparented indicator an explicit cleanup path
- Add comments only when necessary for clarity
- Keep functions focused and concise
- Write descriptive commit messages

## Translations

- Use the extension/preferences gettext functions for all visible text.
- Update `po/pt_BR.po` (and the `po/macos-menu-bar.pot` template when strings change).
- `make build` compiles `po/*.po` into `dist/locale/` with `msgfmt --check`.

## Versioning

- `package.json` versions follow SemVer (`MAJOR.MINOR.PATCH`).
- `metadata.json` `version` is an integer equal to the major version of `package.json`.
- Release tags use `v<package.json version>`; `npm run validate:release` and `make zip` enforce these rules.

## Schema Changes

When changing `schemas/org.gnome.shell.extensions.macosmenubar.gschema.xml`, run `make build` (or `glib-compile-schemas`) to verify the schema compiles. Numeric bounds and enum values should be validated in the schema and in code.

## Commit Messages

Use conventional commit messages:

- `feat:` for new features
- `fix:` for bug fixes
- `docs:` for documentation changes
- `style:` for code style changes
- `refactor:` for code refactoring
- `test:` for adding tests
- `build:` for build system or dependency changes
- `ci:` for CI/CD configuration changes
- `chore:` for maintenance tasks

## Pull Request Process

1. Update documentation (`README.md`, `AGENTS.md` when architecture changes) if needed
2. Ensure `npm run build`, `npm run lint`, `npm test`, `make build`, and `make zip` pass
3. Fill out the pull request template completely, including the type-of-change checkbox and QA checklist
4. Request a review from maintainers
5. Address review feedback promptly

## Testing

Before submitting:

1. Run `npm run build` to verify no TypeScript errors
2. Run `npm run lint` to verify Biome checks pass
3. Run `npm test` to verify pure logic tests pass
4. Run `make build` to verify schema and locale compilation
5. Run `make zip` to verify packaging and package validation
6. Install and test the extension in GNOME Shell 51 (`make install`)
7. Verify settings and lifecycle: enable, change settings/pages, reset sections, disable and re-enable the extension, and restart GNOME Shell

## Questions?

Open an issue for any questions about contributing.
