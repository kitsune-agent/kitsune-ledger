const UNITS: Record<string, number> = {
  ms: 1,
  s: 1000,
  m: 60 * 1000,
  h: 60 * 60 * 1000,
  d: 24 * 60 * 60 * 1000,
  w: 7 * 24 * 60 * 60 * 1000,
};

/**
 * Parse a human-readable duration string like '12h', '7d', '30m', '1w' into milliseconds.
 * Throws on invalid input.
 */
export function parseDuration(input: string): number {
  const match = input.trim().match(/^(\d+(?:\.\d+)?)\s*(ms|s|m|h|d|w)$/);
  if (!match) {
    throw new Error(
      `Invalid duration: "${input}". Use formats like 30m, 12h, 7d, 1w`
    );
  }
  const value = parseFloat(match[1]);
  const unit = match[2];
  return Math.round(value * UNITS[unit]);
}

/** Convert a duration string to a Date in the past relative to now */
export function sinceDate(duration: string): Date {
  const ms = parseDuration(duration);
  return new Date(Date.now() - ms);
}

/** Format milliseconds into a human-readable duration like '2h 14m' or '4m 32s' */
export function formatDuration(ms: number): string {
  if (ms < 1000) return `${ms}ms`;

  const seconds = Math.floor(ms / 1000);
  const minutes = Math.floor(seconds / 60);
  const hours = Math.floor(minutes / 60);
  const days = Math.floor(hours / 24);

  if (days > 0) {
    const remainingHours = hours % 24;
    return remainingHours > 0 ? `${days}d ${remainingHours}h` : `${days}d`;
  }
  if (hours > 0) {
    const remainingMinutes = minutes % 60;
    return remainingMinutes > 0
      ? `${hours}h ${remainingMinutes}m`
      : `${hours}h`;
  }
  if (minutes > 0) {
    const remainingSeconds = seconds % 60;
    return remainingSeconds > 0
      ? `${minutes}m ${remainingSeconds}s`
      : `${minutes}m`;
  }
  return `${seconds}s`;
}
