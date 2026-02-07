import { Database } from "bun:sqlite";
import { openDatabase } from "./db.js";
import { generateId } from "./utils/uuid.js";
import { sinceDate } from "./utils/duration.js";
import type { SessionRow, EventRow } from "./utils/format.js";

// ── Public types ───────────────────────────────────────────────

export interface StartSessionOptions {
  agent: string;
  task?: string;
  model?: string;
  source?: string;
  parentSessionId?: string;
  tags?: string[];
  metadata?: Record<string, unknown>;
}

export interface EndSessionOptions {
  status: "completed" | "failed" | "timed_out";
  costUsd?: number;
  tokensIn?: number;
  tokensOut?: number;
  metadata?: Record<string, unknown>;
}

export interface LogEventOptions {
  type: string;
  message?: string;
  data?: Record<string, unknown>;
}

export interface QueryOptions {
  since?: string;
  agent?: string;
  status?: string;
  source?: string;
  tag?: string;
  limit?: number;
}

export interface TimelineEntry {
  id: string;
  agent_name: string;
  status: string;
  started_at: string;
  ended_at: string | null;
  duration_ms: number | null;
}

export interface SummaryData {
  totalSessions: number;
  completed: number;
  failed: number;
  timedOut: number;
  running: number;
  totalCost: number;
  tokensIn: number;
  tokensOut: number;
  totalDurationMs: number;
  topAgents: { agent: string; count: number }[];
  topSources: { source: string; count: number }[];
}

export interface CostEntry {
  agent: string;
  source: string;
  cost: number;
  sessions: number;
}

// ── Ledger class ───────────────────────────────────────────────

export class Ledger {
  private db: Database;

  constructor(dbPath?: string) {
    this.db = openDatabase(dbPath);
  }

  close(): void {
    this.db.close();
  }

  // ── Sessions ──────────────────────────────────────────────

  startSession(opts: StartSessionOptions): { id: string } {
    const id = generateId();
    const now = new Date().toISOString();

    this.db
      .prepare(
        `INSERT INTO sessions (id, agent_name, task, status, started_at, model, source, parent_session_id, metadata)
         VALUES (?, ?, ?, 'running', ?, ?, ?, ?, ?)`
      )
      .run(
        id,
        opts.agent,
        opts.task ?? null,
        now,
        opts.model ?? null,
        opts.source ?? null,
        opts.parentSessionId ?? null,
        opts.metadata ? JSON.stringify(opts.metadata) : null
      );

    if (opts.tags?.length) {
      const stmt = this.db.prepare(
        "INSERT INTO tags (session_id, tag) VALUES (?, ?)"
      );
      for (const tag of opts.tags) {
        stmt.run(id, tag);
      }
    }

    // Log a start event automatically
    this.logEvent(id, { type: "start", message: `Session started: ${opts.agent}` });

    return { id };
  }

  endSession(sessionId: string, opts: EndSessionOptions): void {
    const session = this.getSession(sessionId);
    if (!session) {
      throw new Error(`Session not found: ${sessionId}`);
    }
    if (session.status !== "running") {
      throw new Error(
        `Session ${sessionId} is already ${session.status}, cannot end`
      );
    }

    const now = new Date().toISOString();
    const startedAt = new Date(session.started_at).getTime();
    const durationMs = Date.now() - startedAt;

    // Merge metadata if the session already has some
    let mergedMetadata: string | null = null;
    if (opts.metadata || session.metadata) {
      const existing = session.metadata ? JSON.parse(session.metadata) : {};
      const incoming = opts.metadata ?? {};
      mergedMetadata = JSON.stringify({ ...existing, ...incoming });
    }

    this.db
      .prepare(
        `UPDATE sessions
         SET status = ?, ended_at = ?, duration_ms = ?, cost_usd = ?, tokens_in = ?, tokens_out = ?, metadata = COALESCE(?, metadata)
         WHERE id = ?`
      )
      .run(
        opts.status,
        now,
        durationMs,
        opts.costUsd ?? null,
        opts.tokensIn ?? null,
        opts.tokensOut ?? null,
        mergedMetadata,
        sessionId
      );
  }

  getSession(sessionId: string): SessionRow | null {
    return (
      (this.db
        .prepare("SELECT * FROM sessions WHERE id = ?")
        .get(sessionId) as SessionRow | undefined) ?? null
    );
  }

  /** Find a session by full ID or prefix (minimum 4 chars) */
  resolveSessionId(idOrPrefix: string): SessionRow | null {
    // Try exact match first
    const exact = this.getSession(idOrPrefix);
    if (exact) return exact;

    if (idOrPrefix.length < 4) {
      throw new Error("Session ID prefix must be at least 4 characters");
    }

    const rows = this.db
      .prepare("SELECT * FROM sessions WHERE id LIKE ? || '%'")
      .all(idOrPrefix) as SessionRow[];

    if (rows.length === 0) return null;
    if (rows.length > 1) {
      throw new Error(
        `Ambiguous session prefix "${idOrPrefix}" matches ${rows.length} sessions`
      );
    }
    return rows[0];
  }

  // ── Events ────────────────────────────────────────────────

  logEvent(sessionId: string, opts: LogEventOptions): void {
    const now = new Date().toISOString();
    this.db
      .prepare(
        `INSERT INTO events (session_id, type, message, data, created_at)
         VALUES (?, ?, ?, ?, ?)`
      )
      .run(
        sessionId,
        opts.type,
        opts.message ?? null,
        opts.data ? JSON.stringify(opts.data) : null,
        now
      );
  }

  getEvents(sessionId: string): EventRow[] {
    return this.db
      .prepare(
        "SELECT * FROM events WHERE session_id = ? ORDER BY created_at ASC"
      )
      .all(sessionId) as EventRow[];
  }

  // ── Tags ──────────────────────────────────────────────────

  getTags(sessionId: string): string[] {
    const rows = this.db
      .prepare("SELECT tag FROM tags WHERE session_id = ?")
      .all(sessionId) as { tag: string }[];
    return rows.map((r) => r.tag);
  }

  // ── Queries ───────────────────────────────────────────────

  getSessions(opts: QueryOptions = {}): SessionRow[] {
    const conditions: string[] = [];
    const params: unknown[] = [];

    if (opts.since) {
      const d = sinceDate(opts.since);
      conditions.push("started_at >= ?");
      params.push(d.toISOString());
    }
    if (opts.agent) {
      conditions.push("agent_name = ?");
      params.push(opts.agent);
    }
    if (opts.status) {
      conditions.push("status = ?");
      params.push(opts.status);
    }
    if (opts.source) {
      conditions.push("source = ?");
      params.push(opts.source);
    }
    if (opts.tag) {
      conditions.push(
        "id IN (SELECT session_id FROM tags WHERE tag = ?)"
      );
      params.push(opts.tag);
    }

    const where =
      conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";
    const limit = opts.limit ?? 50;

    return this.db
      .prepare(
        `SELECT * FROM sessions ${where} ORDER BY started_at DESC LIMIT ?`
      )
      .all(...params, limit) as SessionRow[];
  }

  getTimeline(opts: { since?: string; agent?: string } = {}): TimelineEntry[] {
    const conditions: string[] = [];
    const params: unknown[] = [];

    if (opts.since) {
      const d = sinceDate(opts.since);
      conditions.push("started_at >= ?");
      params.push(d.toISOString());
    }
    if (opts.agent) {
      conditions.push("agent_name = ?");
      params.push(opts.agent);
    }

    const where =
      conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";

    return this.db
      .prepare(
        `SELECT id, agent_name, status, started_at, ended_at, duration_ms
         FROM sessions ${where} ORDER BY started_at ASC`
      )
      .all(...params) as TimelineEntry[];
  }

  getSummary(opts: { since?: string } = {}): SummaryData {
    const conditions: string[] = [];
    const params: unknown[] = [];

    if (opts.since) {
      const d = sinceDate(opts.since);
      conditions.push("started_at >= ?");
      params.push(d.toISOString());
    }

    const where =
      conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";

    const sessions = this.db
      .prepare(`SELECT * FROM sessions ${where}`)
      .all(...params) as SessionRow[];

    const totalSessions = sessions.length;
    let completed = 0,
      failed = 0,
      timedOut = 0,
      running = 0;
    let totalCost = 0,
      tokensIn = 0,
      tokensOut = 0,
      totalDurationMs = 0;

    for (const s of sessions) {
      if (s.status === "completed") completed++;
      else if (s.status === "failed") failed++;
      else if (s.status === "timed_out") timedOut++;
      else if (s.status === "running") running++;

      if (s.cost_usd) totalCost += s.cost_usd;
      if (s.tokens_in) tokensIn += s.tokens_in;
      if (s.tokens_out) tokensOut += s.tokens_out;
      if (s.duration_ms) totalDurationMs += s.duration_ms;
    }

    // Top agents
    const agentCounts = new Map<string, number>();
    for (const s of sessions) {
      agentCounts.set(s.agent_name, (agentCounts.get(s.agent_name) ?? 0) + 1);
    }
    const topAgents = [...agentCounts.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5)
      .map(([agent, count]) => ({ agent, count }));

    // Top sources
    const sourceCounts = new Map<string, number>();
    for (const s of sessions) {
      if (s.source) {
        sourceCounts.set(s.source, (sourceCounts.get(s.source) ?? 0) + 1);
      }
    }
    const topSources = [...sourceCounts.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5)
      .map(([source, count]) => ({ source, count }));

    return {
      totalSessions,
      completed,
      failed,
      timedOut,
      running,
      totalCost,
      tokensIn,
      tokensOut,
      totalDurationMs,
      topAgents,
      topSources,
    };
  }

  getCostBreakdown(
    opts: { since?: string; agent?: string } = {}
  ): CostEntry[] {
    const conditions: string[] = ["cost_usd IS NOT NULL"];
    const params: unknown[] = [];

    if (opts.since) {
      const d = sinceDate(opts.since);
      conditions.push("started_at >= ?");
      params.push(d.toISOString());
    }
    if (opts.agent) {
      conditions.push("agent_name = ?");
      params.push(opts.agent);
    }

    const where = `WHERE ${conditions.join(" AND ")}`;

    return this.db
      .prepare(
        `SELECT agent_name as agent, COALESCE(source, 'unknown') as source,
                SUM(cost_usd) as cost, COUNT(*) as sessions
         FROM sessions ${where}
         GROUP BY agent_name, source
         ORDER BY cost DESC`
      )
      .all(...params) as CostEntry[];
  }

  // ── Maintenance ───────────────────────────────────────────

  garbageCollect(olderThan: string = "30d"): number {
    const cutoff = sinceDate(olderThan);
    const cutoffISO = cutoff.toISOString();

    // Delete events for old sessions first (FK constraint)
    this.db
      .prepare(
        "DELETE FROM events WHERE session_id IN (SELECT id FROM sessions WHERE started_at < ?)"
      )
      .run(cutoffISO);

    // Delete tags
    this.db
      .prepare(
        "DELETE FROM tags WHERE session_id IN (SELECT id FROM sessions WHERE started_at < ?)"
      )
      .run(cutoffISO);

    // Delete sessions
    const result = this.db
      .prepare("DELETE FROM sessions WHERE started_at < ?")
      .run(cutoffISO);

    return result.changes;
  }

  // ── Export ────────────────────────────────────────────────

  exportData(
    opts: { since?: string; format?: "json" | "csv" | "md" } = {}
  ): string {
    const sessions = this.getSessions({ since: opts.since, limit: 10000 });
    const format = opts.format ?? "json";

    if (format === "json") {
      const data = sessions.map((s) => ({
        ...s,
        tags: this.getTags(s.id),
        events: this.getEvents(s.id),
      }));
      return JSON.stringify(data, null, 2);
    }

    if (format === "csv") {
      const header =
        "id,agent_name,task,status,started_at,ended_at,duration_ms,model,cost_usd,tokens_in,tokens_out,source";
      const rows = sessions.map((s) =>
        [
          s.id,
          s.agent_name,
          csvEscape(s.task ?? ""),
          s.status,
          s.started_at,
          s.ended_at ?? "",
          s.duration_ms ?? "",
          s.model ?? "",
          s.cost_usd ?? "",
          s.tokens_in ?? "",
          s.tokens_out ?? "",
          s.source ?? "",
        ].join(",")
      );
      return [header, ...rows].join("\n");
    }

    // Markdown
    const lines: string[] = ["# Kitsune Ledger Export", ""];
    for (const s of sessions) {
      const tags = this.getTags(s.id);
      lines.push(`## ${s.agent_name} — ${s.status}`);
      lines.push(`- **ID:** ${s.id}`);
      if (s.task) lines.push(`- **Task:** ${s.task}`);
      lines.push(`- **Started:** ${s.started_at}`);
      if (s.ended_at) lines.push(`- **Ended:** ${s.ended_at}`);
      if (s.duration_ms != null)
        lines.push(`- **Duration:** ${s.duration_ms}ms`);
      if (s.model) lines.push(`- **Model:** ${s.model}`);
      if (s.cost_usd != null)
        lines.push(`- **Cost:** $${s.cost_usd.toFixed(2)}`);
      if (s.tokens_in != null) lines.push(`- **Tokens in:** ${s.tokens_in}`);
      if (s.tokens_out != null) lines.push(`- **Tokens out:** ${s.tokens_out}`);
      if (s.source) lines.push(`- **Source:** ${s.source}`);
      if (tags.length > 0) lines.push(`- **Tags:** ${tags.join(", ")}`);
      lines.push("");
    }
    return lines.join("\n");
  }
}

function csvEscape(s: string): string {
  if (s.includes(",") || s.includes('"') || s.includes("\n")) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}
