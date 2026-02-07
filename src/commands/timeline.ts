import { Ledger, type TimelineEntry } from "../index.js";
import { statusBadge } from "../utils/format.js";
import { formatDuration } from "../utils/duration.js";
import { shortId } from "../utils/uuid.js";
import pc from "picocolors";

export function timelineCommand(
  opts: { since?: string; agent?: string },
  dbPath?: string
): void {
  const ledger = new Ledger(dbPath);
  try {
    const entries = ledger.getTimeline({
      since: opts.since ?? "12h",
      agent: opts.agent,
    });

    if (entries.length === 0) {
      console.log(pc.gray("No sessions found."));
      return;
    }

    renderTimeline(entries);
  } finally {
    ledger.close();
  }
}

function renderTimeline(entries: TimelineEntry[]): void {
  // Find time range
  const allStarts = entries.map((e) => new Date(e.started_at).getTime());
  const allEnds = entries.map(
    (e) => (e.ended_at ? new Date(e.ended_at) : new Date()).getTime()
  );
  const minTime = Math.min(...allStarts);
  const maxTime = Math.max(...allEnds);
  const totalSpan = maxTime - minTime;

  if (totalSpan === 0) {
    console.log(pc.gray("All sessions have the same timestamp."));
    return;
  }

  // Width of the timeline bar area
  const WIDTH = 60;

  // Generate hour labels for the header
  const startDate = new Date(minTime);
  const endDate = new Date(maxTime);
  const headerHours: string[] = [];
  const hour = new Date(startDate);
  hour.setMinutes(0, 0, 0);
  while (hour.getTime() <= endDate.getTime()) {
    headerHours.push(
      hour.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
    );
    hour.setTime(hour.getTime() + 60 * 60 * 1000);
  }

  // Print header
  const labelWidth = 18;
  if (headerHours.length > 0) {
    const spacing = Math.max(1, Math.floor(WIDTH / Math.max(headerHours.length - 1, 1)));
    let headerLine = " ".repeat(labelWidth);
    for (const h of headerHours.slice(0, Math.floor(WIDTH / 6))) {
      headerLine += pc.gray(h.padEnd(spacing));
    }
    console.log(headerLine);
  }

  // Print separator
  console.log(" ".repeat(labelWidth) + pc.gray("│" + "─".repeat(WIDTH) + "│"));

  // Render each entry as a bar
  for (const entry of entries) {
    const start = new Date(entry.started_at).getTime();
    const end = entry.ended_at
      ? new Date(entry.ended_at).getTime()
      : Date.now();

    const startPos = Math.round(((start - minTime) / totalSpan) * WIDTH);
    const endPos = Math.round(((end - minTime) / totalSpan) * WIDTH);
    const barLen = Math.max(1, endPos - startPos);

    const statusChar =
      entry.status === "completed"
        ? pc.green("━")
        : entry.status === "failed"
          ? pc.red("━")
          : entry.status === "timed_out"
            ? pc.yellow("━")
            : pc.blue("━");

    const bar =
      " ".repeat(startPos) +
      "├" +
      statusChar.repeat(Math.max(0, barLen - 2)) +
      "┤" +
      " ".repeat(Math.max(0, WIDTH - endPos));

    const dur = entry.duration_ms ? formatDuration(entry.duration_ms) : "...";
    const statusIcon =
      entry.status === "completed"
        ? "✅"
        : entry.status === "failed"
          ? "❌"
          : entry.status === "timed_out"
            ? "⏱️"
            : "⏳";

    const label = entry.agent_name.padEnd(labelWidth - 2) + "  ";
    const suffix = ` ${entry.agent_name} (${statusIcon} ${dur})`;

    console.log(pc.cyan(label) + pc.gray("│") + bar + pc.gray("│") + pc.gray(suffix));
  }

  // Print bottom separator
  console.log(" ".repeat(labelWidth) + pc.gray("│" + "─".repeat(WIDTH) + "│"));
}
