import pc from "picocolors";
import { shortId } from "./uuid.js";
import { formatDuration } from "./duration.js";

export type SessionStatus = "running" | "completed" | "failed" | "timed_out";

const STATUS_BADGES: Record<SessionStatus, string> = {
  running: pc.blue("⏳ running"),
  completed: pc.green("✅ completed"),
  failed: pc.red("❌ failed"),
  timed_out: pc.yellow("⏱️  timed_out"),
};

export function statusBadge(status: string): string {
  return STATUS_BADGES[status as SessionStatus] ?? pc.gray(status);
}

export interface SessionRow {
  id: string;
  agent_name: string;
  task: string | null;
  status: string;
  started_at: string;
  ended_at: string | null;
  duration_ms: number | null;
  model: string | null;
  cost_usd: number | null;
  tokens_in: number | null;
  tokens_out: number | null;
  source: string | null;
  metadata: string | null;
  parent_session_id: string | null;
}

export interface EventRow {
  id: number;
  session_id: string;
  type: string;
  message: string | null;
  data: string | null;
  created_at: string;
}

export function formatSession(session: SessionRow, tags: string[]): string {
  const lines: string[] = [];

  const sid = pc.yellow(shortId(session.id));
  const agent = pc.cyan(session.agent_name.padEnd(15));
  const badge = statusBadge(session.status);
  const dur = session.duration_ms
    ? formatDuration(session.duration_ms).padStart(8)
    : "       -";
  const cost =
    session.cost_usd != null
      ? pc.green(`$${session.cost_usd.toFixed(2)}`)
      : "";

  lines.push(`SESSION  ${sid}  ${agent} ${badge}  ${dur}   ${cost}`);

  if (session.task) {
    lines.push(`  Task: ${session.task}`);
  }

  const details: string[] = [];
  if (session.model) details.push(`Model: ${session.model}`);
  if (session.source) details.push(`Source: ${session.source}`);
  if (tags.length > 0) details.push(`Tags: ${tags.join(", ")}`);
  if (details.length > 0) {
    lines.push(`  ${details.join("  ")}`);
  }

  return lines.join("\n");
}

export function formatEvent(event: EventRow): string {
  const time = new Date(event.created_at).toLocaleTimeString();
  const type = pc.magenta(event.type.padEnd(14));
  const msg = event.message ?? "";
  return `  ${pc.gray(time)}  ${type} ${msg}`;
}

export function formatCost(cost: number): string {
  return `$${cost.toFixed(2)}`;
}

export function formatTokens(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(0)}K`;
  return String(n);
}

/** Box-drawing helper for summary output */
export function box(title: string, lines: string[], width = 40): string {
  const top = `╭${"─".repeat(width)}╮`;
  const bottom = `╰${"─".repeat(width)}╯`;
  const sep = `├${"─".repeat(width)}┤`;
  const pad = (s: string) => {
    // Strip ANSI for length calculation
    const stripped = s.replace(/\x1b\[[0-9;]*m/g, "");
    const padding = Math.max(0, width - 2 - stripped.length);
    return `│  ${s}${" ".repeat(padding)}│`;
  };

  const result = [top, pad(title), sep, ...lines.map(pad), bottom];
  return result.join("\n");
}
