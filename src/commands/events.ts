import { Ledger } from "../index.js";
import { formatEvent } from "../utils/format.js";
import { shortId } from "../utils/uuid.js";
import pc from "picocolors";

export function eventsCommand(sessionId: string, dbPath?: string): void {
  const ledger = new Ledger(dbPath);
  try {
    const session = ledger.resolveSessionId(sessionId);
    if (!session) {
      console.error(pc.red(`Session not found: ${sessionId}`));
      process.exit(1);
    }

    const events = ledger.getEvents(session.id);
    if (events.length === 0) {
      console.log(pc.gray("No events found."));
      return;
    }

    console.log(
      pc.bold(
        `Events for session ${pc.yellow(shortId(session.id))} (${pc.cyan(session.agent_name)}):`
      )
    );
    console.log();

    for (const event of events) {
      console.log(formatEvent(event));
      if (event.data) {
        try {
          const data = JSON.parse(event.data);
          console.log(
            `               ${pc.gray(JSON.stringify(data, null, 2).split("\n").join("\n               "))}`
          );
        } catch {
          // data isn't valid JSON, skip
        }
      }
    }
  } finally {
    ledger.close();
  }
}
