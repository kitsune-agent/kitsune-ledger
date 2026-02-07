import { Ledger } from "../index.js";
import pc from "picocolors";

export function eventCommand(
  sessionId: string,
  opts: { type: string; message?: string; data?: string },
  dbPath?: string
): void {
  const ledger = new Ledger(dbPath);
  try {
    const session = ledger.resolveSessionId(sessionId);
    if (!session) {
      console.error(pc.red(`Session not found: ${sessionId}`));
      process.exit(1);
    }

    let data: Record<string, unknown> | undefined;
    if (opts.data) {
      try {
        data = JSON.parse(opts.data);
      } catch {
        console.error(pc.red(`Invalid JSON for --data: ${opts.data}`));
        process.exit(1);
      }
    }

    ledger.logEvent(session.id, {
      type: opts.type,
      message: opts.message,
      data,
    });
    console.log(pc.green(`Event logged: ${opts.type}`));
  } finally {
    ledger.close();
  }
}
