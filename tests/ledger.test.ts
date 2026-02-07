import { describe, test, expect, beforeEach, afterEach } from "bun:test";
import { Ledger } from "../src/index.js";
import { unlinkSync } from "fs";
import { join } from "path";

const TEST_DB = join(import.meta.dir, "test-ledger.db");

let ledger: Ledger;

beforeEach(() => {
  ledger = new Ledger(TEST_DB);
});

afterEach(() => {
  ledger.close();
  try {
    unlinkSync(TEST_DB);
    unlinkSync(TEST_DB + "-wal");
    unlinkSync(TEST_DB + "-shm");
  } catch {
    // files may not exist
  }
});

describe("session lifecycle", () => {
  test("creates and retrieves a session", () => {
    const { id } = ledger.startSession({
      agent: "test-agent",
      task: "Test task",
      model: "claude-opus-4-6",
      source: "manual",
    });

    expect(id).toBeTruthy();
    expect(id.length).toBe(36); // UUID length

    const session = ledger.getSession(id);
    expect(session).not.toBeNull();
    expect(session!.agent_name).toBe("test-agent");
    expect(session!.task).toBe("Test task");
    expect(session!.status).toBe("running");
    expect(session!.model).toBe("claude-opus-4-6");
    expect(session!.source).toBe("manual");
  });

  test("ends a session with completed status", () => {
    const { id } = ledger.startSession({ agent: "test-agent" });

    ledger.endSession(id, {
      status: "completed",
      costUsd: 4.5,
      tokensIn: 150000,
      tokensOut: 45000,
    });

    const session = ledger.getSession(id);
    expect(session!.status).toBe("completed");
    expect(session!.cost_usd).toBe(4.5);
    expect(session!.tokens_in).toBe(150000);
    expect(session!.tokens_out).toBe(45000);
    expect(session!.ended_at).toBeTruthy();
    expect(session!.duration_ms).toBeGreaterThanOrEqual(0);
  });

  test("ends a session with failed status", () => {
    const { id } = ledger.startSession({ agent: "test-agent" });
    ledger.endSession(id, { status: "failed" });

    const session = ledger.getSession(id);
    expect(session!.status).toBe("failed");
  });

  test("throws when ending a non-existent session", () => {
    expect(() =>
      ledger.endSession("nonexistent-id", { status: "completed" })
    ).toThrow("Session not found");
  });

  test("throws when ending an already-ended session", () => {
    const { id } = ledger.startSession({ agent: "test-agent" });
    ledger.endSession(id, { status: "completed" });

    expect(() =>
      ledger.endSession(id, { status: "failed" })
    ).toThrow("already completed");
  });

  test("supports parent session tracking", () => {
    const { id: parentId } = ledger.startSession({
      agent: "forge",
      task: "Parent task",
    });

    const { id: childId } = ledger.startSession({
      agent: "builder-1",
      task: "Sub task",
      parentSessionId: parentId,
    });

    const child = ledger.getSession(childId);
    expect(child!.parent_session_id).toBe(parentId);
  });
});

describe("session ID resolution", () => {
  test("resolves by prefix", () => {
    const { id } = ledger.startSession({ agent: "test-agent" });
    const prefix = id.slice(0, 7);

    const resolved = ledger.resolveSessionId(prefix);
    expect(resolved).not.toBeNull();
    expect(resolved!.id).toBe(id);
  });

  test("resolves by full ID", () => {
    const { id } = ledger.startSession({ agent: "test-agent" });
    const resolved = ledger.resolveSessionId(id);
    expect(resolved).not.toBeNull();
    expect(resolved!.id).toBe(id);
  });

  test("returns null for non-existent prefix", () => {
    const resolved = ledger.resolveSessionId("aaaa");
    expect(resolved).toBeNull();
  });

  test("throws for too-short prefix", () => {
    expect(() => ledger.resolveSessionId("ab")).toThrow(
      "at least 4 characters"
    );
  });
});

describe("events", () => {
  test("logs and retrieves events", () => {
    const { id } = ledger.startSession({ agent: "test-agent" });

    ledger.logEvent(id, {
      type: "commit",
      message: "Initial scaffold",
    });

    ledger.logEvent(id, {
      type: "test_pass",
      message: "12 tests passing",
      data: { passed: 12, failed: 0 },
    });

    const events = ledger.getEvents(id);
    // 2 explicit events + 1 auto-start event
    expect(events.length).toBe(3);
    expect(events[0].type).toBe("start");
    expect(events[1].type).toBe("commit");
    expect(events[1].message).toBe("Initial scaffold");
    expect(events[2].type).toBe("test_pass");
    expect(events[2].data).toBe('{"passed":12,"failed":0}');
  });
});

describe("tags", () => {
  test("creates and retrieves tags", () => {
    const { id } = ledger.startSession({
      agent: "test-agent",
      tags: ["overnight", "greenfield"],
    });

    const tags = ledger.getTags(id);
    expect(tags).toContain("overnight");
    expect(tags).toContain("greenfield");
    expect(tags.length).toBe(2);
  });

  test("filters sessions by tag", () => {
    ledger.startSession({ agent: "a", tags: ["important"] });
    ledger.startSession({ agent: "b", tags: ["other"] });
    ledger.startSession({ agent: "c", tags: ["important"] });

    const sessions = ledger.getSessions({ tag: "important", since: "1h" });
    expect(sessions.length).toBe(2);
  });
});

describe("queries", () => {
  test("filters sessions by agent", () => {
    ledger.startSession({ agent: "forge" });
    ledger.startSession({ agent: "builder" });
    ledger.startSession({ agent: "forge" });

    const sessions = ledger.getSessions({ agent: "forge", since: "1h" });
    expect(sessions.length).toBe(2);
  });

  test("filters sessions by status", () => {
    const { id: id1 } = ledger.startSession({ agent: "a" });
    const { id: id2 } = ledger.startSession({ agent: "b" });
    ledger.endSession(id1, { status: "completed" });

    const completed = ledger.getSessions({ status: "completed", since: "1h" });
    expect(completed.length).toBe(1);

    const running = ledger.getSessions({ status: "running", since: "1h" });
    expect(running.length).toBe(1);
  });

  test("filters sessions by source", () => {
    ledger.startSession({ agent: "a", source: "cron" });
    ledger.startSession({ agent: "b", source: "telegram" });

    const cron = ledger.getSessions({ source: "cron", since: "1h" });
    expect(cron.length).toBe(1);
  });

  test("limits results", () => {
    for (let i = 0; i < 10; i++) {
      ledger.startSession({ agent: `agent-${i}` });
    }

    const sessions = ledger.getSessions({ limit: 3, since: "1h" });
    expect(sessions.length).toBe(3);
  });
});

describe("summary", () => {
  test("calculates correct summary stats", () => {
    const { id: id1 } = ledger.startSession({ agent: "forge", source: "cron" });
    const { id: id2 } = ledger.startSession({ agent: "builder", source: "telegram" });
    const { id: id3 } = ledger.startSession({ agent: "forge", source: "cron" });

    ledger.endSession(id1, {
      status: "completed",
      costUsd: 2.5,
      tokensIn: 100000,
      tokensOut: 30000,
    });
    ledger.endSession(id2, { status: "failed", costUsd: 0.5 });
    ledger.endSession(id3, {
      status: "completed",
      costUsd: 3.0,
      tokensIn: 200000,
      tokensOut: 50000,
    });

    const summary = ledger.getSummary({ since: "1h" });
    expect(summary.totalSessions).toBe(3);
    expect(summary.completed).toBe(2);
    expect(summary.failed).toBe(1);
    expect(summary.totalCost).toBeCloseTo(6.0, 1);
    expect(summary.tokensIn).toBe(300000);
    expect(summary.tokensOut).toBe(80000);
    expect(summary.topAgents[0].agent).toBe("forge");
    expect(summary.topAgents[0].count).toBe(2);
    expect(summary.topSources[0].source).toBe("cron");
    expect(summary.topSources[0].count).toBe(2);
  });
});

describe("cost breakdown", () => {
  test("groups costs by agent and source", () => {
    const { id: id1 } = ledger.startSession({ agent: "forge", source: "cron" });
    const { id: id2 } = ledger.startSession({ agent: "forge", source: "cron" });
    const { id: id3 } = ledger.startSession({ agent: "builder", source: "manual" });

    ledger.endSession(id1, { status: "completed", costUsd: 2.0 });
    ledger.endSession(id2, { status: "completed", costUsd: 3.0 });
    ledger.endSession(id3, { status: "completed", costUsd: 1.0 });

    const costs = ledger.getCostBreakdown({ since: "1h" });
    expect(costs.length).toBe(2);
    // forge+cron should be first (highest cost)
    expect(costs[0].agent).toBe("forge");
    expect(costs[0].cost).toBe(5.0);
    expect(costs[0].sessions).toBe(2);
  });
});

describe("garbage collection", () => {
  test("does not delete recent sessions", () => {
    const { id } = ledger.startSession({ agent: "recent-agent", tags: ["keep"] });
    ledger.logEvent(id, { type: "test", message: "keep me" });

    // GC with 30d threshold — session was just created, should survive
    const deleted = ledger.garbageCollect("30d");
    expect(deleted).toBe(0);

    expect(ledger.getSession(id)).not.toBeNull();
    expect(ledger.getEvents(id).length).toBeGreaterThan(0);
    expect(ledger.getTags(id).length).toBe(1);
  });

  test("deletes old sessions when threshold is exceeded", () => {
    // Directly insert a session with an old started_at to simulate age
    const { id } = ledger.startSession({ agent: "old-agent", tags: ["old"] });
    ledger.logEvent(id, { type: "test", message: "old event" });
    ledger.endSession(id, { status: "completed" });

    // Manually backdate the session by updating started_at in the DB
    // Use a new Ledger to access the same DB
    const { Database } = require("bun:sqlite");
    const db = new Database(TEST_DB);
    const oldDate = new Date(Date.now() - 90 * 24 * 60 * 60 * 1000).toISOString(); // 90 days ago
    db.prepare("UPDATE sessions SET started_at = ? WHERE id = ?").run(oldDate, id);
    db.close();

    // GC with 30d threshold — should delete the backdated session
    const deleted = ledger.garbageCollect("30d");
    expect(deleted).toBe(1);

    expect(ledger.getSession(id)).toBeNull();
    expect(ledger.getEvents(id).length).toBe(0);
    expect(ledger.getTags(id).length).toBe(0);
  });
});

describe("export", () => {
  test("exports as JSON", () => {
    ledger.startSession({
      agent: "forge",
      task: "Export test",
      tags: ["test"],
    });

    const output = ledger.exportData({ since: "1h", format: "json" });
    const data = JSON.parse(output);
    expect(data.length).toBe(1);
    expect(data[0].agent_name).toBe("forge");
    expect(data[0].tags).toContain("test");
  });

  test("exports as CSV", () => {
    ledger.startSession({ agent: "forge", task: "CSV test" });

    const output = ledger.exportData({ since: "1h", format: "csv" });
    const lines = output.split("\n");
    expect(lines[0]).toContain("id,agent_name");
    expect(lines.length).toBe(2);
    expect(lines[1]).toContain("forge");
  });

  test("exports as markdown", () => {
    ledger.startSession({ agent: "forge", task: "MD test" });

    const output = ledger.exportData({ since: "1h", format: "md" });
    expect(output).toContain("# Kitsune Ledger Export");
    expect(output).toContain("forge");
    expect(output).toContain("MD test");
  });
});

describe("timeline", () => {
  test("returns timeline entries ordered by start time", () => {
    ledger.startSession({ agent: "first" });
    // Small delay to ensure ordering
    ledger.startSession({ agent: "second" });

    const timeline = ledger.getTimeline({ since: "1h" });
    expect(timeline.length).toBe(2);
    expect(timeline[0].agent_name).toBe("first");
    expect(timeline[1].agent_name).toBe("second");
  });
});
