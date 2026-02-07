import { Ledger } from "../index.js";
import { box, formatCost, formatTokens } from "../utils/format.js";
import { formatDuration } from "../utils/duration.js";
import pc from "picocolors";

export function summaryCommand(
  opts: { since?: string },
  dbPath?: string
): void {
  const ledger = new Ledger(dbPath);
  try {
    const since = opts.since ?? "24h";
    const summary = ledger.getSummary({ since });

    if (summary.totalSessions === 0) {
      console.log(pc.gray("No sessions found."));
      return;
    }

    const successRate =
      summary.totalSessions > 0
        ? Math.round((summary.completed / summary.totalSessions) * 100)
        : 0;

    const lines: string[] = [
      `Sessions:  ${summary.totalSessions}`,
      `${pc.green("✅ Completed:")} ${summary.completed}  (${successRate}%)`,
    ];

    if (summary.failed > 0) {
      lines.push(`${pc.red("❌ Failed:")} ${summary.failed}`);
    }
    if (summary.timedOut > 0) {
      lines.push(`${pc.yellow("⏱️  Timed out:")} ${summary.timedOut}`);
    }
    if (summary.running > 0) {
      lines.push(`${pc.blue("⏳ Running:")} ${summary.running}`);
    }

    lines.push(`Total cost: ${pc.green(formatCost(summary.totalCost))}`);
    lines.push(
      `Total tokens: ${formatTokens(summary.tokensIn)} in / ${formatTokens(summary.tokensOut)} out`
    );
    lines.push(`Active time: ${formatDuration(summary.totalDurationMs)}`);
    lines.push("");

    if (summary.topAgents.length > 0) {
      lines.push("Top agents:");
      for (const { agent, count } of summary.topAgents) {
        const dots = ".".repeat(Math.max(1, 20 - agent.length));
        lines.push(`  ${agent} ${dots} ${count} session${count !== 1 ? "s" : ""}`);
      }
      lines.push("");
    }

    if (summary.topSources.length > 0) {
      lines.push("Top sources:");
      for (const { source, count } of summary.topSources) {
        const dots = ".".repeat(Math.max(1, 20 - source.length));
        lines.push(`  ${source} ${dots} ${count} session${count !== 1 ? "s" : ""}`);
      }
    }

    console.log(box(`🦊 Kitsune Ledger — Last ${since}`, lines));
  } finally {
    ledger.close();
  }
}
