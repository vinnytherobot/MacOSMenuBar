import Clutter from "gi://Clutter";
import GLib from "gi://GLib";

type VirtualKeyboard = InstanceType<typeof Clutter.VirtualInputDevice>;

/**
 * Injects keyboard shortcuts into the focused application through a virtual
 * Clutter keyboard device. GNOME Shell runs inside the user session, so the
 * device lands on the same seat the user is typing on.
 *
 * Creation is lazy: the device is only instantiated when a shortcut is
 * actually needed (for example when the Edit menu is opened). Some
 * environments (notably X11) may not support virtual devices, so failures are
 * caught and `available` reports whether shortcuts can be used.
 */
export class KeyboardInjector {
  private _device: VirtualKeyboard | null = null;
  private _failed = false;
  private _disposed = false;

  start(): boolean {
    if (this._disposed) return false;
    if (this._device) return true;
    if (this._failed) return false;

    try {
      const seat = global.stage.context.get_backend().get_default_seat();
      this._device = seat.create_virtual_device(Clutter.InputDeviceType.KEYBOARD_DEVICE);
      return true;
    } catch (error) {
      this._device = null;
      this._failed = true;
      console.warn(`macOS Menu Bar: virtual keyboard unavailable: ${error}`);
      return false;
    }
  }

  get available(): boolean {
    return this._device !== null;
  }

  /**
   * Sends a key combination. Modifiers are pressed in order, then the key is
   * pressed and released, and modifiers are released in reverse order.
   */
  sendShortcut(modifiers: readonly number[], keyval: number): boolean {
    if (!this._device && !this.start()) return false;
    const device = this._device;
    if (!device) return false;

    try {
      const startTime = GLib.get_monotonic_time();
      const events: [number, Clutter.KeyState][] = [];
      for (const modifier of modifiers) {
        events.push([modifier, Clutter.KeyState.PRESSED]);
      }
      events.push([keyval, Clutter.KeyState.PRESSED]);
      events.push([keyval, Clutter.KeyState.RELEASED]);
      for (let index = modifiers.length - 1; index >= 0; index--) {
        events.push([modifiers[index], Clutter.KeyState.RELEASED]);
      }

      events.forEach(([symbol, state], index) => {
        device.notify_keyval(startTime + index * 1000, symbol, state);
      });
      return true;
    } catch (error) {
      this._device = null;
      this._failed = true;
      console.warn(`macOS Menu Bar: failed to inject shortcut: ${error}`);
      return false;
    }
  }

  sendControl(keyval: number): void {
    this.sendShortcut([Clutter.KEY_Control_L], keyval);
  }

  stop(): void {
    // VirtualInputDevice has no public destroy API; drop our reference and
    // prevent the injector from being reused after the extension is disabled.
    this._device = null;
    this._disposed = true;
    this._failed = false;
  }
}
