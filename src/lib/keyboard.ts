import Clutter from "gi://Clutter";
import GLib from "gi://GLib";

/**
 * Injects keyboard shortcuts into the focused application through a virtual
 * Clutter keyboard device. GNOME Shell runs inside the user session, so the
 * device lands on the same seat the user is typing on.
 *
 * Some environments (notably X11) may not support virtual devices. Creation
 * is therefore guarded and `available` reports whether shortcuts can be used.
 */
export class KeyboardInjector {
  private _device: InstanceType<typeof Clutter.VirtualInputDevice> | null = null;

  start(): void {
    try {
      const seat = Clutter.get_default_backend().get_default_seat();
      this._device = seat.create_virtual_device(Clutter.InputDeviceType.KEYBOARD_DEVICE);
    } catch (error) {
      this._device = null;
      console.warn(`macOS Menu Bar: virtual keyboard unavailable: ${error}`);
    }
  }

  get available(): boolean {
    return this._device !== null;
  }

  sendControl(keyval: number): void {
    if (!this._device) return;

    const device = this._device;
    const now = GLib.get_monotonic_time();

    device.notify_keyval(now, Clutter.KEY_Control_L, Clutter.KeyState.PRESSED);
    device.notify_keyval(now + 1000, keyval, Clutter.KeyState.PRESSED);
    device.notify_keyval(now + 2000, keyval, Clutter.KeyState.RELEASED);
    device.notify_keyval(now + 3000, Clutter.KEY_Control_L, Clutter.KeyState.RELEASED);
  }

  stop(): void {
    this._device = null;
  }
}
