/**
 * Persistence — SQLite through Node's built-in `node:sqlite` (no native deps).
 * Games are stored as versioned JSON documents with optimistic concurrency;
 * transcripts are append-only rows. See DECISIONS.md (D-004) for the Postgres path.
 */
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import type { GameState, TranscriptMessage } from "../engine/types";

type Stmt = { run: (...a: unknown[]) => { changes: number | bigint }; get: (...a: unknown[]) => unknown; all: (...a: unknown[]) => unknown[] };
type DB = { exec: (sql: string) => void; prepare: (sql: string) => Stmt; close: () => void };


let db: DB | null = null;

export function getDb(): DB {
  if (db) return db;
  const file = process.env.DATABASE_PATH || path.join(process.cwd(), "data", "room307.db");
  if (file !== ":memory:") fs.mkdirSync(path.dirname(file), { recursive: true });
  // getBuiltinModule keeps bundlers (Turbopack) from rewriting the import.
  const { DatabaseSync } = (process as unknown as { getBuiltinModule: (m: string) => unknown }).getBuiltinModule("node:sqlite") as { DatabaseSync: new (f: string) => DB };
  db = new DatabaseSync(file);
  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA busy_timeout = 5000;
    PRAGMA foreign_keys = ON;
    CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY, value TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS players (id TEXT PRIMARY KEY, created_at INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS games (
      id TEXT PRIMARY KEY,
      player_id TEXT NOT NULL REFERENCES players(id),
      case_id TEXT NOT NULL,
      status TEXT NOT NULL,
      state TEXT NOT NULL,
      version INTEGER NOT NULL DEFAULT 1,
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS games_player ON games(player_id, updated_at DESC);
    CREATE TABLE IF NOT EXISTS messages (
      seq INTEGER PRIMARY KEY AUTOINCREMENT,
      game_id TEXT NOT NULL REFERENCES games(id) ON DELETE CASCADE,
      character TEXT NOT NULL,
      data TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS messages_game ON messages(game_id, character, seq);
    CREATE TABLE IF NOT EXISTS ai_usage (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      game_id TEXT NOT NULL,
      at INTEGER NOT NULL,
      provider TEXT NOT NULL,
      model TEXT NOT NULL,
      input_tokens INTEGER NOT NULL,
      output_tokens INTEGER NOT NULL,
      cost_usd REAL NOT NULL,
      accepted INTEGER NOT NULL,
      reason TEXT
    );
  `);
  return db;
}

export function getSecret(): string {
  if (process.env.SESSION_SECRET && process.env.SESSION_SECRET.length >= 32) return process.env.SESSION_SECRET;
  const d = getDb();
  const row = d.prepare("SELECT value FROM meta WHERE key = 'session_secret'").get() as { value: string } | undefined;
  if (row) return row.value;
  const secret = crypto.randomBytes(32).toString("hex");
  d.prepare("INSERT OR IGNORE INTO meta(key, value) VALUES ('session_secret', ?)").run(secret);
  return (d.prepare("SELECT value FROM meta WHERE key = 'session_secret'").get() as { value: string }).value;
}

export function ensurePlayer(id: string) {
  getDb().prepare("INSERT OR IGNORE INTO players(id, created_at) VALUES (?, ?)").run(id, Date.now());
}

export function insertGame(playerId: string, state: GameState) {
  const now = Date.now();
  getDb().prepare("INSERT INTO games(id, player_id, case_id, status, state, version, created_at, updated_at) VALUES (?, ?, ?, ?, ?, 1, ?, ?)")
    .run(state.id, playerId, state.caseId, state.status, JSON.stringify(state), now, now);
}

export function loadGame(playerId: string, gameId: string): { state: GameState; version: number } | null {
  const row = getDb().prepare("SELECT state, version FROM games WHERE id = ? AND player_id = ?").get(gameId, playerId) as { state: string; version: number } | undefined;
  if (!row) return null;
  return { state: JSON.parse(row.state) as GameState, version: Number(row.version) };
}

/** Returns false on version conflict. */
export function saveGame(playerId: string, state: GameState, expectedVersion: number): boolean {
  const r = getDb().prepare("UPDATE games SET state = ?, status = ?, version = version + 1, updated_at = ? WHERE id = ? AND player_id = ? AND version = ?")
    .run(JSON.stringify(state), state.status, Date.now(), state.id, playerId, expectedVersion);
  return Number(r.changes) === 1;
}

export function listGames(playerId: string) {
  return (getDb().prepare("SELECT id, case_id, status, created_at, updated_at, state FROM games WHERE player_id = ? ORDER BY updated_at DESC LIMIT 20").all(playerId) as {
    id: string; case_id: string; status: string; created_at: number; updated_at: number; state: string;
  }[]).map((r) => {
    const s = JSON.parse(r.state) as GameState;
    return { id: r.id, caseId: r.case_id, status: r.status, createdAt: r.created_at, updatedAt: r.updated_at, clock: s.clock, evidence: s.evidence.length, score: s.result?.score.total ?? null, correct: s.result?.correct ?? null };
  });
}

export function deleteGame(playerId: string, gameId: string) {
  const d = getDb();
  d.prepare("DELETE FROM messages WHERE game_id IN (SELECT id FROM games WHERE id = ? AND player_id = ?)").run(gameId, playerId);
  d.prepare("DELETE FROM games WHERE id = ? AND player_id = ?").run(gameId, playerId);
}

export function appendMessages(gameId: string, msgs: TranscriptMessage[]) {
  const st = getDb().prepare("INSERT INTO messages(game_id, character, data) VALUES (?, ?, ?)");
  for (const m of msgs) st.run(gameId, m.character, JSON.stringify(m));
}

export function loadTranscript(gameId: string, character: string, limit = 200): TranscriptMessage[] {
  const rows = getDb().prepare("SELECT data FROM (SELECT seq, data FROM messages WHERE game_id = ? AND character = ? ORDER BY seq DESC LIMIT ?) ORDER BY seq ASC").all(gameId, character, limit) as { data: string }[];
  return rows.map((r) => JSON.parse(r.data) as TranscriptMessage);
}

export function logAiUsage(gameId: string, provider: string, model: string, input: number, output: number, cost: number, accepted: boolean, reason?: string) {
  getDb().prepare("INSERT INTO ai_usage(game_id, at, provider, model, input_tokens, output_tokens, cost_usd, accepted, reason) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)")
    .run(gameId, Date.now(), provider, model, input, output, cost, accepted ? 1 : 0, reason ?? null);
}

export function aiUsageSummary() {
  return getDb().prepare("SELECT COUNT(*) AS calls, COALESCE(SUM(input_tokens),0) AS input, COALESCE(SUM(output_tokens),0) AS output, COALESCE(SUM(cost_usd),0) AS cost, COALESCE(SUM(accepted),0) AS accepted FROM ai_usage").get();
}

export function healthCheck(): boolean {
  try {
    getDb().prepare("SELECT 1").get();
    return true;
  } catch {
    return false;
  }
}
