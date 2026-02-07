import { randomUUID } from "crypto";

export function generateId(): string {
  return randomUUID();
}

/** First 7 chars of a UUID for display (like git short hashes) */
export function shortId(id: string): string {
  return id.slice(0, 7);
}
