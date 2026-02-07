import { Ledger } from "../index.js";
import pc from "picocolors";

export function initCommand(dbPath?: string): void {
  const ledger = new Ledger(dbPath);
  ledger.close();
  console.log(pc.green("Ledger database initialized."));
}
