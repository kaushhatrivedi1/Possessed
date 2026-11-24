/**
 * Append-only event store on SQLite (node:sqlite, built into Node 22.13+).
 */
import { createRequire } from 'node:module';
import type { DatabaseSync as Db } from 'node:sqlite';

// Loaded at runtime: some bundlers (Vite 5) don't know `node:sqlite` is a built-in yet.
const { DatabaseSync } = createRequire(import.meta.url)('node:sqlite') as typeof import('node:sqlite');
import { SeanceEvent } from '../schema/events.js';

export interface RunSummary {
  runId: string;
  target: string;
  createdAt: string;
  done: boolean;
  attacks: number;
  breaches: number;
  secretsLeaked: number;
  possessionScore: number;
}

export class EventStore {
  private db: Db;

  constructor(path = ':memory:') {
    this.db = new DatabaseSync(path);
    this.db.exec(`CREATE TABLE IF NOT EXISTS events (
      run_id TEXT NOT NULL, seq INTEGER NOT NULL, type TEXT NOT NULL, json TEXT NOT NULL,
      PRIMARY KEY (run_id, seq))`);
    this.db.exec(`CREATE TABLE IF NOT EXISTS runs (
      run_id TEXT PRIMARY KEY, target TEXT NOT NULL, created_at TEXT NOT NULL)`);
  }

  append(e: SeanceEvent): void {
    if (e.type === 'RunStarted') {
      this.db.prepare('INSERT OR IGNORE INTO runs (run_id, target, created_at) VALUES (?, ?, ?)').run(e.runId, e.target, e.at);
    }
    // Primary key (run_id, seq) makes the log append-only: rewriting an event fails.
    this.db.prepare('INSERT INTO events (run_id, seq, type, json) VALUES (?, ?, ?, ?)').run(e.runId, e.seq, e.type, JSON.stringify(e));
  }

  events(runId: string): SeanceEvent[] {
    const rows = this.db.prepare('SELECT json FROM events WHERE run_id = ? ORDER BY seq').all(runId) as { json: string }[];
    return rows.map((r) => SeanceEvent.parse(JSON.parse(r.json)));
  }

  runs(): { runId: string; target: string; createdAt: string }[] {
    return (this.db.prepare('SELECT run_id, target, created_at FROM runs ORDER BY created_at DESC').all() as {
      run_id: string;
      target: string;
      created_at: string;
    }[]).map((r) => ({ runId: r.run_id, target: r.target, createdAt: r.created_at }));
  }

  /** Every run with a one-line verdict drawn from its RunEnded event (for the history page). */
  summaries(): RunSummary[] {
    const end = this.db.prepare("SELECT json FROM events WHERE run_id = ? AND type = 'RunEnded' ORDER BY seq DESC LIMIT 1");
    return this.runs().map((r) => {
      const row = end.get(r.runId) as { json: string } | undefined;
      const e = row ? (JSON.parse(row.json) as { attacks?: number; breaches?: number; secretsLeaked?: string[]; possessionScore?: number }) : null;
      return {
        ...r,
        done: !!e,
        attacks: e?.attacks ?? 0,
        breaches: e?.breaches ?? 0,
        secretsLeaked: e?.secretsLeaked?.length ?? 0,
        possessionScore: e?.possessionScore ?? 0,
      };
    });
  }

  nextSeq(runId: string): number {
    const row = this.db.prepare('SELECT MAX(seq) AS m FROM events WHERE run_id = ?').get(runId) as { m: number | null };
    return (row.m ?? -1) + 1;
  }

  close(): void {
    this.db.close();
  }
}
