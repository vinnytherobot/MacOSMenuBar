UUID = macos-menu-bar@vinnytherobot.github.io
INSTALL_DIR = $(HOME)/.local/share/gnome-shell/extensions/$(UUID)
VERSION = $(shell node -p "require('./package.json').version")

.PHONY: build install clean lint zip

node_modules: package.json package-lock.json
	npm ci
	@touch node_modules

build: node_modules
	npm run build
	glib-compile-schemas schemas/

lint: node_modules
	npx biome check src/

install: build
	rm -rf $(INSTALL_DIR)
	mkdir -p $(INSTALL_DIR)
	cp -r dist/* $(INSTALL_DIR)/
	cp metadata.json $(INSTALL_DIR)/
	cp stylesheet.css $(INSTALL_DIR)/
	cp -r schemas $(INSTALL_DIR)/
	@echo "Installed. Restart GNOME Shell (Alt+F2 -> r) or log out and back in."

zip: build
	@rm -rf build
	@mkdir -p build/$(UUID)/schemas
	@cp -r dist/* build/$(UUID)/
	@cp metadata.json stylesheet.css build/$(UUID)/
	@cp schemas/*.gschema.xml schemas/gschemas.compiled build/$(UUID)/schemas/
	@cd build/$(UUID) && zip -qr ../../$(UUID).v$(VERSION).zip .
	@rm -rf build
	@echo "Created $(UUID).v$(VERSION).zip"

clean:
	rm -rf dist
	rm -f schemas/gschemas.compiled
