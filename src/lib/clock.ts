export interface ClockFormatOptions {
  use24h: boolean;
  showSeconds: boolean;
  showDate: boolean;
  showWeekday: boolean;
}

export function buildClockFormat(options: ClockFormatOptions): string {
  const timeFormat = options.use24h
    ? options.showSeconds
      ? "%H:%M:%S"
      : "%H:%M"
    : options.showSeconds
      ? "%-I:%M:%S %p"
      : "%-I:%M %p";

  const dateParts: string[] = [];
  if (options.showWeekday) dateParts.push("%a");
  if (options.showDate) dateParts.push("%b %-d");

  return dateParts.length > 0 ? `${dateParts.join(" ")}  ${timeFormat}` : timeFormat;
}

export function formatClock(
  date: Date,
  options: ClockFormatOptions,
  formatDate: (date: Date, format: string) => string,
): string {
  return formatDate(date, buildClockFormat(options));
}

/**
 * Returns the delay until the next clock tick (plus a small margin so the
 * callback runs after the boundary). Without seconds, ticks are aligned to the
 * next minute instead of waking up every second.
 */
export function clockUpdateDelayMs(now: Date, showSeconds: boolean): number {
  if (showSeconds) {
    return Math.max(50, 1000 - now.getMilliseconds() + 25);
  }

  const msIntoMinute = now.getSeconds() * 1000 + now.getMilliseconds();
  return Math.max(50, 60_000 - msIntoMinute + 25);
}
