import { Ledger } from "../index.js";
import pc from "picocolors";

export function gcCommand(
  opts: { olderThan?: string },
  dbPath?: string
): void {
  const ledger = new Ledger(dbPath);
  try {
    const deleted = ledger.garbageCollect(opts.olderThan ?? "30d");
    if (deleted === 0) {
      console.log(pc.gray("No old sessions to clean up."));
    } else {
      console.log(pc.green(`Cleaned up ${deleted} old session${deleted !== 1 ? "s" : ""}.`));
    }
  } finally {
    ledger.close();
  }
}
