import Clutter from "gi://Clutter";
import type Gio from "gi://Gio";
import GLib from "gi://GLib";
import Pango from "gi://Pango";
import St from "gi://St";
import { type ClockFormatOptions, clockUpdateDelayMs, formatClock } from "./clock.js";
import { type DateMenuInternals, getClockBox, getQuickSettings } from "./shellInternals.js";
import { SignalManager } from "./signalManager.js";
import { VisibilityGuard } from "./visibility.js";

function formatWithLocalGLibTime(date: Date, format: string): string {
  const dateTime = GLib.DateTime.new_local(
    date.getFullYear(),
    date.getMonth() + 1,
    date.getDate(),
    date.getHours(),
    date.getMinutes(),
    date.getSeconds(),
  );
  return dateTime.format(format) ?? "";
}

/**
 * Replaces the GNOME date menu clock with a macOS-style formatted label while
 * preserving the original clock display, notification indicator and popup.
 */
export class MacClock {
  private _desktopSettings: Gio.Settings;
  private _signals = new SignalManager();
  private _clockGuard: VisibilityGuard | null = null;
  private _label: St.Label | null = null;
  private _dateMenu: DateMenuInternals | null = null;
  private _originalParent: Clutter.Actor | null = null;
  private _originalIndex = -1;
  private _originalAccessibleName = "";
  private _sourceId: number | null = null;
  private _enabled = false;

  constructor(desktopSettings: Gio.Settings) {
    this._desktopSettings = desktopSettings;
  }

  get enabled(): boolean {
    return this._enabled;
  }

  get clockLabel(): St.Label | null {
    return this._label;
  }

  enable(): boolean {
    if (this._enabled) return true;

    const info = getClockBox();
    if (!info) return false;

    this._enabled = true;
    this._dateMenu = info.dateMenu;
    this._originalAccessibleName = info.dateMenu.accessible_name ?? "";

    this._clockGuard = new VisibilityGuard(info.clockDisplay);
    this._clockGuard.hide();

    this._label = new St.Label({
      style_class: "macos-menubar-clock",
      x_align: Clutter.ActorAlign.CENTER,
      y_align: Clutter.ActorAlign.CENTER,
    });
    this._label.clutter_text.ellipsize = Pango.EllipsizeMode.NONE;
    info.box.insert_child_above(this._label, info.clockDisplay);
    this._update();
    this.relocate();

    info.dateMenu.add_style_class_name("macos-menubar-button");
    info.dateMenu.add_style_class_name("macos-menubar-clock-button");

    for (const key of [
      "clock-format",
      "clock-show-seconds",
      "clock-show-date",
      "clock-show-weekday",
    ]) {
      this._signals.connect(this._desktopSettings, `changed::${key}`, () => {
        this._update();
        this._scheduleNextTick();
      });
    }

    this._scheduleNextTick();
    return true;
  }

  applyTextStyle(style: string): void {
    this._label?.set_style(style);
  }

  /**
   * Moves the clock container into GNOME's right status box once Quick
   * Settings is available. Safe to call repeatedly.
   */
  relocate(): void {
    if (!this._enabled || !this._dateMenu || this._originalParent) return;

    const rightBox = getQuickSettings()?.container.get_parent() ?? null;
    const container = this._dateMenu.container;
    const originalParent = container.get_parent();
    if (rightBox && originalParent && originalParent !== rightBox) {
      this._originalParent = originalParent;
      this._originalIndex = originalParent.get_children().indexOf(container);
      originalParent.remove_child(container);
      rightBox.add_child(container);
    }
  }

  disable(): void {
    if (this._sourceId !== null) {
      GLib.source_remove(this._sourceId);
      this._sourceId = null;
    }

    this._signals.disconnectAll();

    if (this._clockGuard) {
      this._clockGuard.restore();
      this._clockGuard = null;
    }

    if (this._label) {
      this._label.get_parent()?.remove_child(this._label);
      this._label.destroy();
      this._label = null;
    }

    if (this._dateMenu) {
      this._dateMenu.remove_style_class_name("macos-menubar-button");
      this._dateMenu.remove_style_class_name("macos-menubar-clock-button");
      this._dateMenu.accessible_name = this._originalAccessibleName;

      const container = this._dateMenu.container;
      if (this._originalParent) {
        container.get_parent()?.remove_child(container);
        const index =
          this._originalIndex >= 0
            ? Math.min(this._originalIndex, this._originalParent.get_children().length)
            : -1;
        if (index >= 0) {
          this._originalParent.insert_child_at_index(container, index);
        } else {
          this._originalParent.add_child(container);
        }
      }
    }

    this._dateMenu = null;
    this._originalParent = null;
    this._originalIndex = -1;
    this._originalAccessibleName = "";
    this._enabled = false;
  }

  private _clockOptions(): ClockFormatOptions {
    return {
      use24h: this._desktopSettings.get_string("clock-format") !== "12h",
      showSeconds: this._desktopSettings.get_boolean("clock-show-seconds"),
      showDate: this._desktopSettings.get_boolean("clock-show-date"),
      showWeekday: this._desktopSettings.get_boolean("clock-show-weekday"),
    };
  }

  private _update(): void {
    if (!this._label) return;

    const now = new Date();
    const text = formatClock(now, this._clockOptions(), formatWithLocalGLibTime);
    if (this._label.text !== text) {
      this._label.text = text;
      this._label.accessible_name = text;
      if (this._dateMenu) this._dateMenu.accessible_name = text;
    }
  }

  private _scheduleNextTick(): void {
    if (this._sourceId !== null) {
      GLib.source_remove(this._sourceId);
      this._sourceId = null;
    }
    if (!this._enabled) return;

    const showSeconds = this._desktopSettings.get_boolean("clock-show-seconds");
    const delay = clockUpdateDelayMs(new Date(), showSeconds);
    this._sourceId = GLib.timeout_add(GLib.PRIORITY_DEFAULT, delay, () => {
      this._sourceId = null;
      this._update();
      this._scheduleNextTick();
      return GLib.SOURCE_REMOVE;
    });
  }
}
