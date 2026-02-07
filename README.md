# 🦊 Kitsune Ledger

**`git log` for AI agent sessions.** Track what your agents did, how long they took, what they cost, and whether they succeeded — all from the command line.

## Why

When you run autonomous AI agents overnight (via [OpenClaw](https://github.com/nicobailey/openclaw), Claude Code, cron jobs, or any other orchestrator), you wake up with no clear picture of:

- What agents ran and for how long
- What they built, changed, or shipped
- How much it cost (tokens, API calls)
- Which tasks succeeded vs failed vs timed out
- The timeline of events across multiple concurrent agents

Kitsune Ledger solves this with a lightweight local SQLite ledger that agents can log to and humans can query from.

**Inspired by:** [gryph](https://x.com/abh1sek/status/2018185409587769498) (agent audit trail concept), the growing need for agent observability in the OpenClaw/MoltBot ecosystem, and the pain of debugging overnight agent runs from scattered log files.

## Install

```bash
# Clone and link
git clone https://github.com/kitsune-agent/kitsune-ledger.git
cd kitsune-ledger
bun install
bun link

# Or run directly
bun run src/cli.ts <command>
```

Requires [Bun](https://bun.sh) v1.0+.

## Quick Start

```bash
# Initialize the database
ledger init

# Start a session (prints session ID)
SESSION=$(ledger start --agent forge --task "Build timezone converter" --model claude-opus-4-6 --source cron --tag overnight --tag greenfield)

# Log events as work happens
ledger event $SESSION --type commit --message "Initial scaffold"
ledger event $SESSION --type test_pass --message "12 tests passing" --data '{"passed":12,"failed":0}'
ledger event $SESSION --type pr_created --message "PR #42 opened"

# End the session with final stats
ledger end $SESSION --status completed --cost 4.50 --tokens-in 150000 --tokens-out 45000

# See what happened
ledger log --since 12h
ledger summary
ledger timeline
```

## Commands

### `ledger start` — Begin a session

```bash
ledger start --agent <name> --task <description> [--model <model>] [--source <source>] [--parent <id>] [--tag <tag>...]
```

Prints the session ID to stdout for use in subsequent commands.

### `ledger event <session-id>` — Log an event

```bash
ledger event <session-id> --type <type> --message <message> [--data <json>]
```

Event types: `start`, `commit`, `test_pass`, `test_fail`, `error`, `pr_created`, `deploy`, `file_changed`, `custom`

### `ledger end <session-id>` — Close a session

```bash
ledger end <session-id> --status <completed|failed|timed_out> [--cost <usd>] [--tokens-in <n>] [--tokens-out <n>]
```

### `ledger log` — View session history

```bash
ledger log [--since 12h] [--agent forge] [--status completed] [--source cron] [--tag overnight] [--limit 10]
```

Shows a `git log`-style view of sessions with status badges, durations, costs, and event counts.

### `ledger summary` — Dashboard overview

```bash
ledger summary [--since 24h]
```

One command to answer "what happened while I slept":

```
╭──────────────────────────────────────╮
│  🦊 Kitsune Ledger — Last 24 Hours  │
├──────────────────────────────────────┤
│  Sessions:  7                        │
│  ✅ Completed: 5  (71%)              │
│  ❌ Failed: 1                        │
│  ⏱️  Timed out: 1                    │
│  Total cost: $12.40                  │
│  Total tokens: 842K in / 156K out    │
│  Active time: 4h 22m                 │
│                                      │
│  Top agents:                         │
│    forge ............ 3 sessions     │
│    builder .......... 2 sessions     │
│    researcher ....... 2 sessions     │
╰──────────────────────────────────────╯
```

### `ledger timeline` — Visual timeline

```bash
ledger timeline [--since 12h] [--agent forge]
```

ASCII timeline showing concurrent agent activity — great for seeing overlaps in overnight runs.

### `ledger events <session-id>` — Event detail

```bash
ledger events <session-id>
```

Shows all events for a session in chronological order.

### `ledger cost` — Cost breakdown

```bash
ledger cost [--since 7d] [--agent forge]
```

Breakdown of spending by agent and source.

### `ledger export` — Export data

```bash
ledger export [--since 7d] [--format json|csv|md]
```

Export sessions with events and tags for external analysis.

### `ledger gc` — Garbage collect

```bash
ledger gc [--older-than 30d]
```

Remove old sessions to keep the database lean.

### Global options

```bash
ledger --db /path/to/custom.db <command>  # Use a custom database location
```

Default database: `~/.kitsune-ledger/ledger.db`

## Library API

Use Kitsune Ledger as a TypeScript library in your own tools:

```typescript
import { Ledger } from "kitsune-ledger";

const ledger = new Ledger(); // uses default ~/.kitsune-ledger/ledger.db

// Start a session
const { id } = ledger.startSession({
  agent: "forge",
  task: "Build timezone converter CLI",
  model: "claude-opus-4-6",
  source: "cron",
  tags: ["overnight", "greenfield"],
});

// Log events
ledger.logEvent(id, {
  type: "commit",
  message: "Initial project scaffold",
});

ledger.logEvent(id, {
  type: "test_pass",
  message: "12 tests passing",
  data: { passed: 12, failed: 0 },
});

// End session
ledger.endSession(id, {
  status: "completed",
  costUsd: 4.5,
  tokensIn: 150000,
  tokensOut: 45000,
});

// Query
const sessions = ledger.getSessions({ since: "8h", source: "cron" });
const summary = ledger.getSummary({ since: "24h" });
const timeline = ledger.getTimeline({ since: "24h" });
const costs = ledger.getCostBreakdown({ since: "7d" });

// Export
const json = ledger.exportData({ since: "7d", format: "json" });
const csv = ledger.exportData({ since: "7d", format: "csv" });
const md = ledger.exportData({ since: "7d", format: "md" });

// Cleanup
ledger.garbageCollect("30d");
ledger.close();
```

## Integration with Agent Workflows

### Shell script wrapper

```bash
#!/bin/bash
# Run an agent task with ledger tracking
SESSION=$(ledger start --agent "$1" --task "$2" --source cron)

# Run the actual agent work
if claude --model claude-opus-4-6 -p "$2" 2>/dev/null; then
  ledger end "$SESSION" --status completed
else
  ledger end "$SESSION" --status failed
fi
```

### OpenClaw / MoltBot cron

```bash
# In your cron job, wrap the agent invocation:
SESSION=$(ledger start --agent forge --task "Overnight build" --source cron --tag overnight)
# ... run agent ...
ledger event "$SESSION" --type commit --message "$(git log -1 --oneline)"
ledger end "$SESSION" --status completed --cost "$ESTIMATED_COST"
```

### Sub-agent tracking

```bash
# Parent session
PARENT=$(ledger start --agent orchestrator --task "Complex refactor" --source telegram)

# Child sessions
CHILD1=$(ledger start --agent researcher --task "Analyze codebase" --parent "$PARENT")
CHILD2=$(ledger start --agent builder --task "Implement changes" --parent "$PARENT")
```

## Data Storage

- **Location:** `~/.kitsune-ledger/ledger.db` (SQLite)
- **Tables:** `sessions`, `events`, `tags`
- **Schema:** See `src/db.ts` for the full schema
- **No external services** — everything is local

## Duration Formats

All `--since` and `--older-than` options accept human-friendly durations:

| Format | Meaning |
|--------|---------|
| `30m`  | 30 minutes |
| `12h`  | 12 hours |
| `7d`   | 7 days |
| `1w`   | 1 week |
| `500ms`| 500 milliseconds |
| `30s`  | 30 seconds |

## Session ID Resolution

Session IDs are UUIDs, but you only need to type the first 4+ characters:

```bash
# Full ID
ledger end a3f8e2b1-1234-5678-9abc-def012345678 --status completed

# Prefix (4+ chars)
ledger end a3f8 --status completed
```

## Development

```bash
bun install
bun test        # Run all 57 tests
bun run build   # Build single executable
```

## Tech Stack

- **Runtime:** [Bun](https://bun.sh)
- **Database:** Bun's built-in SQLite (`bun:sqlite`)
- **CLI framework:** [Commander.js](https://github.com/tj/commander.js)
- **Colors:** [picocolors](https://github.com/alexeyraspopov/picocolors)
- **Zero external services** — purely local

## License

MIT
