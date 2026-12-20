import fs from "node:fs";
import path from "node:path";
import Database from "better-sqlite3";
import { seedIfEmpty } from "./seed";

let db: Database.Database | null = null;

export function getDb(dbPath = path.join(process.cwd(), "data", "ops-queue.db")): Database.Database {
  if (db) return db;

  fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  const instance = new Database(dbPath);
  instance.pragma("journal_mode = WAL");
  instance.pragma("foreign_keys = ON");

  seedIfEmpty(instance);
  db = instance;
  return db;
}