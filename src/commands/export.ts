import { Ledger } from "../index.js";
import pc from "picocolors";

export function exportCommand(
  opts: { since?: string; format?: string },
  dbPath?: string
): void {
  const validFormats = ["json", "csv", "md"];
  const format = opts.format ?? "json";

  if (!validFormats.includes(format)) {
    console.error(
      pc.red(
        `Invalid format: "${format}". Must be one of: ${validFormats.join(", ")}`
      )
    );
    process.exit(1);
  }

  const ledger = new Ledger(dbPath);
  try {
    const output = ledger.exportData({
      since: opts.since,
      format: format as "json" | "csv" | "md",
    });
    console.log(output);
  } finally {
    ledger.close();
  }
}
