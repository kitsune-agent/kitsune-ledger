import { describe, test, expect } from "bun:test";
import {
  formatCost,
  formatTokens,
  box,
  statusBadge,
  formatSession,
  type SessionRow,
} from "../src/utils/format.js";

describe("formatCost", () => {
  test("formats cost with two decimals", () => {
    expect(formatCost(4.5)).toBe("$4.50");
    expect(formatCost(0)).toBe("$0.00");
    expect(formatCost(12.345)).toBe("$12.35");
  });
});

describe("formatTokens", () => {
  test("formats small numbers as-is", () => {
    expect(formatTokens(500)).toBe("500");
  });

  test("formats thousands as K", () => {
    expect(formatTokens(150_000)).toBe("150K");
  });

  test("formats millions as M", () => {
    expect(formatTokens(1_500_000)).toBe("1.5M");
  });
});

describe("statusBadge", () => {
  test("returns badge for known statuses", () => {
    // Just check it doesn't throw and returns something
    expect(statusBadge("completed")).toContain("completed");
    expect(statusBadge("failed")).toContain("failed");
    expect(statusBadge("running")).toContain("running");
    expect(statusBadge("timed_out")).toContain("timed_out");
  });

  test("returns gray text for unknown status", () => {
    const result = statusBadge("unknown");
    expect(result).toContain("unknown");
  });
});

describe("box", () => {
  test("creates a box with title and lines", () => {
    const result = box("Test Title", ["Line 1", "Line 2"]);
    expect(result).toContain("╭");
    expect(result).toContain("╰");
    expect(result).toContain("Test Title");
    expect(result).toContain("Line 1");
    expect(result).toContain("Line 2");
  });
});

describe("formatSession", () => {
  test("formats a session with all fields", () => {
    const session: SessionRow = {
      id: "a3f8e2b1-1234-5678-9abc-def012345678",
      agent_name: "forge",
      task: "Build timezone converter",
      status: "completed",
      started_at: new Date().toISOString(),
      ended_at: new Date().toISOString(),
      duration_ms: 8040000,
      model: "claude-opus-4-6",
      cost_usd: 4.5,
      tokens_in: 150000,
      tokens_out: 45000,
      source: "cron",
      metadata: null,
      parent_session_id: null,
    };

    const result = formatSession(session, ["overnight", "greenfield"]);
    expect(result).toContain("a3f8e2b");
    expect(result).toContain("forge");
    expect(result).toContain("Build timezone converter");
    expect(result).toContain("$4.50");
    expect(result).toContain("cron");
    expect(result).toContain("overnight, greenfield");
  });
});
