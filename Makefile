UUID := macos-menu-bar@vinnytherobot.github.io
INSTALL_DIR := $(HOME)/.local/share/gnome-shell/extensions/$(UUID)
VERSION := $(shell node -p "require('./package.json').version")
GETTEXT_DOMAIN := macos-menu-bar
PO_FILES := $(wildcard po/*.po)
LOCALE_TARGETS := $(patsubst po/%.po,dist/locale/%/LC_MESSAGES/$(GETTEXT_DOMAIN).mo,$(PO_FILES))
ZIP_FILE := $(UUID).v$(VERSION).zip

.PHONY: build install clean lint test zip locale validate-release validate-package

node_modules: package.json package-lock.json
	npm ci
	@touch node_modules

build: node_modules
	rm -rf dist
	npm run build
	mkdir -p dist/schemas
	cp schemas/*.gschema.xml dist/schemas/
	glib-compile-schemas dist/schemas/
	@$(MAKE) locale

locale: $(LOCALE_TARGETS)

dist/locale/%/LC_MESSAGES/$(GETTEXT_DOMAIN).mo: po/%.po
	@mkdir -p $(dir $@)
	msgfmt --check -o $@ $<

lint: node_modules
	npm run lint

test: node_modules
	npm test

validate-release:
	node scripts/validate-release.mjs

validate-package:
	node scripts/validate-package.mjs $(ZIP_FILE)

install: build
	rm -rf $(INSTALL_DIR)
	mkdir -p $(INSTALL_DIR)
	cp -r dist/* $(INSTALL_DIR)/
	cp metadata.json stylesheet.css $(INSTALL_DIR)/
	@echo "Installed. Restart GNOME Shell (Alt+F2 -> r) or log out and back in."

zip: build
	@node scripts/validate-release.mjs
	@rm -f $(ZIP_FILE)
	@rm -rf build
	@mkdir -p build/$(UUID)
	@cp -r dist/* build/$(UUID)/
	@cp metadata.json stylesheet.css build/$(UUID)/
	@cd build/$(UUID) && zip -qr ../../$(ZIP_FILE) .
	@rm -rf build
	@node scripts/validate-package.mjs $(ZIP_FILE)
	@echo "Created $(ZIP_FILE)"

clean:
	rm -rf dist .test-dist build
	rm -f schemas/gschemas.compiled $(ZIP_FILE)
