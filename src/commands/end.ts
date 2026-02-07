import { Ledger } from "../index.js";
import pc from "picocolors";

export function endCommand(
  sessionId: string,
  opts: {
    status: string;
    cost?: string;
    tokensIn?: string;
    tokensOut?: string;
  },
  dbPath?: string
): void {
  const validStatuses = ["completed", "failed", "timed_out"];
  if (!validStatuses.includes(opts.status)) {
    console.error(
      pc.red(
        `Invalid status: "${opts.status}". Must be one of: ${validStatuses.join(", ")}`
      )
    );
    process.exit(1);
  }

  const ledger = new Ledger(dbPath);
  try {
    const session = ledger.resolveSessionId(sessionId);
    if (!session) {
      console.error(pc.red(`Session not found: ${sessionId}`));
      process.exit(1);
    }

    ledger.endSession(session.id, {
      status: opts.status as "completed" | "failed" | "timed_out",
      costUsd: opts.cost ? parseFloat(opts.cost) : undefined,
      tokensIn: opts.tokensIn ? parseInt(opts.tokensIn, 10) : undefined,
      tokensOut: opts.tokensOut ? parseInt(opts.tokensOut, 10) : undefined,
    });

    console.log(pc.green(`Session ${sessionId} ended: ${opts.status}`));
  } finally {
    ledger.close();
  }
}
