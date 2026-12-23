import assert from "node:assert/strict";
import { test } from "node:test";
import {
  buildClockFormat,
  type ClockFormatOptions,
  clockUpdateDelayMs,
  formatClock,
} from "../src/lib/clock.js";

const base: ClockFormatOptions = {
  use24h: true,
  showSeconds: false,
  showDate: false,
  showWeekday: false,
};

test("buildClockFormat builds 24h formats", () => {
  assert.equal(buildClockFormat(base), "%H:%M");
  assert.equal(buildClockFormat({ ...base, showSeconds: true }), "%H:%M:%S");
});

test("buildClockFormat builds 12h formats", () => {
  assert.equal(buildClockFormat({ ...base, use24h: false }), "%-I:%M %p");
  assert.equal(buildClockFormat({ ...base, use24h: false, showSeconds: true }), "%-I:%M:%S %p");
});

test("buildClockFormat composes weekday and date before the time", () => {
  assert.equal(
    buildClockFormat({ ...base, showDate: true, showWeekday: true }),
    "%a %b %-d  %H:%M",
  );
  assert.equal(buildClockFormat({ ...base, showDate: true }), "%b %-d  %H:%M");
  assert.equal(buildClockFormat({ ...base, showWeekday: true }), "%a  %H:%M");
});

test("formatClock delegates to the provided formatter", () => {
  const date = new Date("2026-12-23T17:24:05Z");
  const output = formatClock(date, { ...base, showDate: true }, (value, format) => {
    return `${value.toISOString()}|${format}`;
  });
  assert.equal(output, "2026-12-23T17:24:05.000Z|%b %-d  %H:%M");
});

test("clockUpdateDelayMs aligns to seconds when seconds are visible", () => {
  const date = new Date(2026, 0, 1, 12, 0, 12, 500);
  assert.equal(clockUpdateDelayMs(date, true), 525);
  assert.equal(clockUpdateDelayMs(new Date(2026, 0, 1, 12, 0, 0, 0), true), 1025);
  assert.equal(clockUpdateDelayMs(new Date(2026, 0, 1, 12, 0, 0, 999), true), 50);
});

test("clockUpdateDelayMs aligns to the next minute without seconds", () => {
  const date = new Date(2026, 0, 1, 12, 0, 12, 500);
  assert.equal(clockUpdateDelayMs(date, false), 47_525);
  assert.equal(clockUpdateDelayMs(new Date(2026, 0, 1, 12, 0, 0, 0), false), 60_025);
  assert.equal(clockUpdateDelayMs(new Date(2026, 0, 1, 12, 0, 59, 999), false), 50);
});
