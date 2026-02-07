import { Ledger } from "../index.js";
import { formatCost } from "../utils/format.js";
import pc from "picocolors";

export function costCommand(
  opts: { since?: string; agent?: string },
  dbPath?: string
): void {
  const ledger = new Ledger(dbPath);
  try {
    const entries = ledger.getCostBreakdown({
      since: opts.since ?? "24h",
      agent: opts.agent,
    });

    if (entries.length === 0) {
      console.log(pc.gray("No cost data found."));
      return;
    }

    let totalCost = 0;
    let totalSessions = 0;

    console.log(
      pc.bold(
        `${"Agent".padEnd(20)} ${"Source".padEnd(15)} ${"Cost".padStart(10)} ${"Sessions".padStart(10)}`
      )
    );
    console.log(pc.gray("─".repeat(58)));

    for (const entry of entries) {
      totalCost += entry.cost;
      totalSessions += entry.sessions;
      console.log(
        `${pc.cyan(entry.agent.padEnd(20))} ${entry.source.padEnd(15)} ${pc.green(formatCost(entry.cost).padStart(10))} ${String(entry.sessions).padStart(10)}`
      );
    }

    console.log(pc.gray("─".repeat(58)));
    console.log(
      `${"TOTAL".padEnd(20)} ${"".padEnd(15)} ${pc.green(pc.bold(formatCost(totalCost).padStart(10)))} ${String(totalSessions).padStart(10)}`
    );
  } finally {
    ledger.close();
  }
}
