import { Extension } from "resource:///org/gnome/shell/extensions/extension.js";
import { MenuBar } from "./lib/menuBar.js";

export default class MacosMenuBarExtension extends Extension {
  private _menuBar: MenuBar | null = null;

  enable(): void {
    this._menuBar = new MenuBar();
    this._menuBar.enable(this.getSettings(), this.gettext.bind(this));
  }

  disable(): void {
    if (this._menuBar) {
      this._menuBar.disable();
      this._menuBar = null;
    }
  }
}
