import assert from "node:assert/strict";
import { test } from "node:test";
import { type VisibilityActor, VisibilityGuard } from "../src/lib/visibility.js";

class MockActor implements VisibilityActor {
  visible: boolean;
  private _nextId = 1;
  private _listeners = new Map<number, () => void>();

  constructor(visible: boolean) {
    this.visible = visible;
  }

  connect(signal: string, callback: (...args: unknown[]) => void): number {
    if (signal !== "notify::visible") throw new Error(`Unexpected signal: ${signal}`);
    const id = this._nextId++;
    this._listeners.set(id, () => callback());
    return id;
  }

  disconnect(id: number): void {
    this._listeners.delete(id);
  }

  externalSet(visible: boolean): void {
    this.visible = visible;
    for (const listener of [...this._listeners.values()]) listener();
  }

  get listenerCount(): number {
    return this._listeners.size;
  }
}

test("hide suppresses external visibility changes until restore", () => {
  const actor = new MockActor(true);
  const guard = new VisibilityGuard(actor);

  guard.hide();
  assert.equal(actor.visible, false);
  assert.equal(guard.hidden, true);

  actor.externalSet(true);
  assert.equal(actor.visible, false);
  assert.equal(guard.baselineVisible, true);

  guard.restore();
  assert.equal(actor.visible, true);
  assert.equal(guard.hidden, false);
  assert.equal(actor.listenerCount, 0);
});

test("baseline tracks external visibility changes while hidden", () => {
  const actor = new MockActor(false);
  const guard = new VisibilityGuard(actor);

  guard.hide();
  assert.equal(actor.visible, false);

  actor.externalSet(false);
  guard.restore();
  assert.equal(actor.visible, false);

  const actor2 = new MockActor(false);
  const guard2 = new VisibilityGuard(actor2);
  guard2.hide();
  actor2.externalSet(true);
  assert.equal(actor2.visible, false);
  guard2.restore();
  assert.equal(actor2.visible, true);
});

test("show restores the latest baseline and hidden can be reapplied", () => {
  const actor = new MockActor(true);
  const guard = new VisibilityGuard(actor);

  guard.hide();
  actor.externalSet(false);
  guard.show();
  assert.equal(actor.visible, false);
  assert.equal(guard.hidden, false);

  guard.hide();
  assert.equal(actor.visible, false);
  guard.restore();
  assert.equal(actor.visible, false);
});

test("restore disconnects the guard signal", () => {
  const actor = new MockActor(true);
  const guard = new VisibilityGuard(actor);
  guard.hide();
  guard.restore();
  assert.equal(actor.listenerCount, 0);

  actor.externalSet(true);
  assert.equal(actor.visible, true);
});
