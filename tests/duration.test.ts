import { describe, test, expect } from "bun:test";
import { parseDuration, formatDuration, sinceDate } from "../src/utils/duration.js";

describe("parseDuration", () => {
  test("parses milliseconds", () => {
    expect(parseDuration("500ms")).toBe(500);
  });

  test("parses seconds", () => {
    expect(parseDuration("30s")).toBe(30_000);
  });

  test("parses minutes", () => {
    expect(parseDuration("5m")).toBe(300_000);
  });

  test("parses hours", () => {
    expect(parseDuration("12h")).toBe(43_200_000);
  });

  test("parses days", () => {
    expect(parseDuration("7d")).toBe(604_800_000);
  });

  test("parses weeks", () => {
    expect(parseDuration("1w")).toBe(604_800_000);
  });

  test("throws on invalid input", () => {
    expect(() => parseDuration("abc")).toThrow("Invalid duration");
    expect(() => parseDuration("12x")).toThrow("Invalid duration");
    expect(() => parseDuration("")).toThrow("Invalid duration");
  });
});

describe("formatDuration", () => {
  test("formats sub-second", () => {
    expect(formatDuration(500)).toBe("500ms");
  });

  test("formats seconds", () => {
    expect(formatDuration(5_000)).toBe("5s");
  });

  test("formats minutes and seconds", () => {
    expect(formatDuration(272_000)).toBe("4m 32s");
  });

  test("formats hours and minutes", () => {
    expect(formatDuration(8_040_000)).toBe("2h 14m");
  });

  test("formats days and hours", () => {
    expect(formatDuration(90_000_000)).toBe("1d 1h");
  });

  test("formats exact hours", () => {
    expect(formatDuration(3_600_000)).toBe("1h");
  });

  test("formats exact minutes", () => {
    expect(formatDuration(120_000)).toBe("2m");
  });
});

describe("sinceDate", () => {
  test("returns a Date in the past", () => {
    const before = Date.now();
    const date = sinceDate("1h");
    const after = Date.now();

    // The date should be roughly 1 hour ago
    const expected = before - 3_600_000;
    expect(date.getTime()).toBeGreaterThanOrEqual(expected - 100);
    expect(date.getTime()).toBeLessThanOrEqual(after - 3_600_000 + 100);
  });
});
