import { describe, test, expect, beforeEach, afterEach } from "bun:test";
import { join } from "path";
import { unlinkSync } from "fs";

const TEST_DB = join(import.meta.dir, "test-cli.db");
const CLI = join(import.meta.dir, "..", "src", "cli.ts");

function run(...args: string[]): { stdout: string; stderr: string; exitCode: number } {
  const result = Bun.spawnSync(["bun", CLI, "--db", TEST_DB, ...args]);
  return {
    stdout: result.stdout.toString().trim(),
    stderr: result.stderr.toString().trim(),
    exitCode: result.exitCode,
  };
}

afterEach(() => {
  try {
    unlinkSync(TEST_DB);
    unlinkSync(TEST_DB + "-wal");
    unlinkSync(TEST_DB + "-shm");
  } catch {
    // files may not exist
  }
});

describe("CLI integration", () => {
  test("init creates database", () => {
    const result = run("init");
    expect(result.stdout).toContain("initialized");
  });

  test("start creates a session and prints ID", () => {
    const result = run("start", "--agent", "test-agent", "--task", "Test task");
    expect(result.exitCode).toBe(0);
    // Should print a UUID
    expect(result.stdout.length).toBe(36);
  });

  test("full session lifecycle via CLI", () => {
    // Start
    const startResult = run("start", "--agent", "cli-agent", "--task", "CLI test", "--source", "manual");
    expect(startResult.exitCode).toBe(0);
    const sessionId = startResult.stdout;

    // Log event
    const eventResult = run("event", sessionId, "--type", "commit", "--message", "Initial commit");
    expect(eventResult.exitCode).toBe(0);
    expect(eventResult.stdout).toContain("Event logged");

    // End
    const endResult = run("end", sessionId, "--status", "completed", "--cost", "2.50");
    expect(endResult.exitCode).toBe(0);

    // Log
    const logResult = run("log", "--since", "1h");
    expect(logResult.exitCode).toBe(0);
    expect(logResult.stdout).toContain("cli-agent");
    expect(logResult.stdout).toContain("completed");

    // Events
    const eventsResult = run("events", sessionId);
    expect(eventsResult.exitCode).toBe(0);
    expect(eventsResult.stdout).toContain("commit");
    expect(eventsResult.stdout).toContain("Initial commit");

    // Summary
    const summaryResult = run("summary", "--since", "1h");
    expect(summaryResult.exitCode).toBe(0);
    expect(summaryResult.stdout).toContain("Sessions:");

    // Cost
    const costResult = run("cost", "--since", "1h");
    expect(costResult.exitCode).toBe(0);
    expect(costResult.stdout).toContain("cli-agent");

    // Export JSON
    const exportResult = run("export", "--since", "1h", "--format", "json");
    expect(exportResult.exitCode).toBe(0);
    const data = JSON.parse(exportResult.stdout);
    expect(data.length).toBe(1);
  });

  test("end rejects invalid status", () => {
    const startResult = run("start", "--agent", "test");
    const sessionId = startResult.stdout;

    const endResult = run("end", sessionId, "--status", "bogus");
    expect(endResult.exitCode).not.toBe(0);
  });

  test("event errors on non-existent session", () => {
    run("init"); // ensure db exists
    const result = run("event", "nonexistent-id-1234", "--type", "test");
    expect(result.exitCode).not.toBe(0);
  });

  test("log shows empty message when no sessions", () => {
    const result = run("log", "--since", "1h");
    expect(result.stdout).toContain("No sessions found");
  });

  test("gc runs without error", () => {
    const result = run("gc", "--older-than", "0ms");
    expect(result.exitCode).toBe(0);
  });

  test("start with tags", () => {
    const result = run("start", "--agent", "forge", "--tag", "overnight", "greenfield");
    expect(result.exitCode).toBe(0);
    const sessionId = result.stdout;

    const logResult = run("log", "--since", "1h", "--tag", "overnight");
    expect(logResult.stdout).toContain("forge");
    expect(logResult.stdout).toContain("overnight");
  });

  test("help flag works", () => {
    const result = run("--help");
    expect(result.stdout).toContain("Kitsune Ledger");
    expect(result.stdout).toContain("ledger");
  });
});
