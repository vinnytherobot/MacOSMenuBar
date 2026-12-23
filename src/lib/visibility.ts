export interface VisibilityActor {
  visible: boolean;
  connect(signal: string, callback: (...args: unknown[]) => void): number;
  disconnect(id: number): void;
}

/**
 * Keeps an actor hidden (or restored to its natural visibility) while staying
 * in sync with visibility changes made by GNOME Shell itself.
 *
 * The guard remembers the actor's natural/baseline visibility whenever the
 * Shell changes it. If the Shell tries to show the actor while the extension
 * wants it hidden, the guard suppresses that change and updates the baseline,
 * so restoring later reflects the latest desired state instead of a stale
 * snapshot captured at enable() time.
 */
export class VisibilityGuard {
  private _actor: VisibilityActor;
  private _baselineVisible: boolean;
  private _hidden = false;
  private _applying = false;
  private _signalId: number | null = null;

  constructor(actor: VisibilityActor) {
    this._actor = actor;
    this._baselineVisible = actor.visible;
    this._signalId = actor.connect("notify::visible", () => this._onVisibleChanged());
  }

  get hidden(): boolean {
    return this._hidden;
  }

  get baselineVisible(): boolean {
    return this._baselineVisible;
  }

  hide(): void {
    this._hidden = true;
    this._apply(false);
  }

  show(): void {
    this._hidden = false;
    this._apply(this._baselineVisible);
  }

  /** Disconnects the guard and restores the latest natural visibility. */
  restore(): void {
    this._hidden = false;
    this._apply(this._baselineVisible);
    if (this._signalId !== null) {
      this._actor.disconnect(this._signalId);
      this._signalId = null;
    }
  }

  private _apply(visible: boolean): void {
    if (this._actor.visible === visible) return;
    this._applying = true;
    try {
      this._actor.visible = visible;
    } finally {
      this._applying = false;
    }
  }

  private _onVisibleChanged(): void {
    if (this._applying) return;

    this._baselineVisible = this._actor.visible;
    if (this._hidden && this._actor.visible) {
      this._apply(false);
    }
  }
}
