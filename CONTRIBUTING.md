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
5. Submit a pull request

## Development Setup

```bash
git clone https://github.com/vinnytherobot/MacOSMenuBar.git
cd MacOSMenuBar
npm install
npm run build
```

## Coding Standards

- Use TypeScript with strict type checking
- Follow the Biome formatting and lint rules (`npm run lint`)
- Add comments only when necessary for clarity
- Keep functions focused and concise
- Write descriptive commit messages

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

1. Update documentation if needed
2. Ensure `npm run build` and `npm run lint` pass without errors
3. Fill out the pull request template completely
4. Request a review from maintainers
5. Address review feedback promptly

## Testing

Before submitting:

1. Run `npm run build` to verify no TypeScript errors
2. Run `npm run lint` to verify Biome checks pass
3. Install and test the extension in GNOME Shell (`make install`)
4. Verify all settings work correctly in the preferences window

## Questions?

Open an issue for any questions about contributing.
