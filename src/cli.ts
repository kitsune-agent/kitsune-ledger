#!/usr/bin/env bun
import { Command } from "commander";
import { initCommand } from "./commands/init.js";
import { startCommand } from "./commands/start.js";
import { eventCommand } from "./commands/event.js";
import { endCommand } from "./commands/end.js";
import { logCommand } from "./commands/log.js";
import { timelineCommand } from "./commands/timeline.js";
import { summaryCommand } from "./commands/summary.js";
import { eventsCommand } from "./commands/events.js";
import { costCommand } from "./commands/cost.js";
import { exportCommand } from "./commands/export.js";
import { gcCommand } from "./commands/gc.js";

const program = new Command();

program
  .name("ledger")
  .description("🦊 Kitsune Ledger — Agent activity ledger & timeline")
  .version("1.0.0")
  .option("--db <path>", "Path to the ledger database file");

program
  .command("init")
  .description("Create the database and tables (idempotent)")
  .action(() => initCommand(program.opts().db));

program
  .command("start")
  .description("Start a new agent session")
  .requiredOption("--agent <name>", "Agent name (e.g. forge, builder-1)")
  .option("--task <description>", "Human-readable task description")
  .option("--model <model>", "Model used (e.g. claude-opus-4-6)")
  .option("--source <source>", "Session source (forge, telegram, cron, manual)")
  .option("--parent <session-id>", "Parent session ID for sub-agent tracking")
  .option("--tag <tags...>", "Tags for the session")
  .action((opts) => startCommand(opts, program.opts().db));

program
  .command("event <session-id>")
  .description("Log an event to a session")
  .requiredOption("--type <type>", "Event type (commit, test_pass, error, etc.)")
  .option("--message <message>", "Event message")
  .option("--data <json>", "JSON data blob")
  .action((sessionId, opts) => eventCommand(sessionId, opts, program.opts().db));

program
  .command("end <session-id>")
  .description("Close a session with final stats")
  .requiredOption(
    "--status <status>",
    "Final status (completed, failed, timed_out)"
  )
  .option("--cost <usd>", "Estimated cost in USD")
  .option("--tokens-in <n>", "Input tokens used")
  .option("--tokens-out <n>", "Output tokens used")
  .action((sessionId, opts) => endCommand(sessionId, opts, program.opts().db));

program
  .command("log")
  .description("Show session log (like git log)")
  .option("--since <duration>", "Time window (e.g. 12h, 7d)", "24h")
  .option("--agent <name>", "Filter by agent name")
  .option("--status <status>", "Filter by status")
  .option("--source <source>", "Filter by source")
  .option("--tag <tag>", "Filter by tag")
  .option("--limit <n>", "Maximum number of sessions to show")
  .action((opts) => logCommand(opts, program.opts().db));

program
  .command("timeline")
  .description("Show a visual timeline of sessions")
  .option("--since <duration>", "Time window (e.g. 12h, 7d)", "12h")
  .option("--agent <name>", "Filter by agent name")
  .action((opts) => timelineCommand(opts, program.opts().db));

program
  .command("summary")
  .description("Dashboard-style summary of recent activity")
  .option("--since <duration>", "Time window (e.g. 24h, 7d)", "24h")
  .action((opts) => summaryCommand(opts, program.opts().db));

program
  .command("events <session-id>")
  .description("Show all events for a session")
  .action((sessionId) => eventsCommand(sessionId, program.opts().db));

program
  .command("cost")
  .description("Cost breakdown by agent and source")
  .option("--since <duration>", "Time window (e.g. 24h, 7d)", "24h")
  .option("--agent <name>", "Filter by agent name")
  .action((opts) => costCommand(opts, program.opts().db));

program
  .command("export")
  .description("Export data for external analysis")
  .option("--since <duration>", "Time window")
  .option("--format <format>", "Output format (json, csv, md)", "json")
  .action((opts) => exportCommand(opts, program.opts().db));

program
  .command("gc")
  .description("Garbage collect old sessions")
  .option(
    "--older-than <duration>",
    "Delete sessions older than this (default: 30d)",
    "30d"
  )
  .action((opts) => gcCommand({ olderThan: opts.olderThan }, program.opts().db));

program.parse();
