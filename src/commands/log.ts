import { Ledger } from "../index.js";
import { formatSession } from "../utils/format.js";
import pc from "picocolors";

export function logCommand(
  opts: {
    since?: string;
    agent?: string;
    status?: string;
    source?: string;
    tag?: string;
    limit?: string;
  },
  dbPath?: string
): void {
  const ledger = new Ledger(dbPath);
  try {
    const sessions = ledger.getSessions({
      since: opts.since ?? "24h",
      agent: opts.agent,
      status: opts.status,
      source: opts.source,
      tag: opts.tag,
      limit: opts.limit ? parseInt(opts.limit, 10) : undefined,
    });

    if (sessions.length === 0) {
      console.log(pc.gray("No sessions found."));
      return;
    }

    for (const session of sessions) {
      const tags = ledger.getTags(session.id);
      const events = ledger.getEvents(session.id);

      // Build event summary
      const typeCounts = new Map<string, number>();
      for (const e of events) {
        typeCounts.set(e.type, (typeCounts.get(e.type) ?? 0) + 1);
      }
      const eventSummaryParts = [...typeCounts.entries()]
        .filter(([t]) => t !== "start")
        .map(([type, count]) => `${count} ${type}`);
      const eventSummary =
        events.length > 0
          ? `Events: ${events.length} (${eventSummaryParts.join(", ")})`
          : "";

      console.log(formatSession(session, tags));
      if (eventSummary) {
        console.log(`  ${pc.gray(eventSummary)}`);
      }
      console.log();
    }
  } finally {
    ledger.close();
  }
}
