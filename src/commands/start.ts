import { Ledger } from "../index.js";

export function startCommand(
  opts: {
    agent: string;
    task?: string;
    model?: string;
    source?: string;
    parent?: string;
    tag?: string[];
  },
  dbPath?: string
): void {
  const ledger = new Ledger(dbPath);
  try {
    const { id } = ledger.startSession({
      agent: opts.agent,
      task: opts.task,
      model: opts.model,
      source: opts.source,
      parentSessionId: opts.parent,
      tags: opts.tag,
    });
    // Print just the ID to stdout so scripts can capture it
    console.log(id);
  } finally {
    ledger.close();
  }
}
