import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "bun:test";
import Database from "better-sqlite3";
import { seedIfEmpty } from "../src/lib/seed";
import { createRequestSchema } from "../src/lib/validation";

const tempDirs: string[] = [];

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop()!;
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

describe("validation", () => {
  it("rejects malformed request payloads", () => {
    expect(createRequestSchema.safeParse({ title: "ab", priority: 1, skill: "api", effortPoints: 1 }).success).toBe(false);
    expect(createRequestSchema.safeParse({ title: "Valid title", priority: 4, skill: "api", effortPoints: 1 }).success).toBe(false);
    expect(createRequestSchema.safeParse({ title: "Valid title", priority: 1, skill: "devops", effortPoints: 1 }).success).toBe(false);
    expect(createRequestSchema.safeParse({ title: "Valid title", priority: 1, skill: "api", effortPoints: 6 }).success).toBe(false);
  });
});

describe("seed persistence", () => {
  it("seeds once and does not overwrite data on subsequent runs", () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ops-queue-"));
    tempDirs.push(dir);
    const dbPath = path.join(dir, "test.db");
    const seedPath = path.join(process.cwd(), "data", "seed.json");

    const db1 = new Database(dbPath);
    const first = seedIfEmpty(db1, seedPath);
    expect(first.seeded).toBe(true);

    db1.prepare("UPDATE requests SET unassigned_reason = 'no_capacity' WHERE id = 'R101'").run();
    db1.close();

    // Simulate restart
    const db2 = new Database(dbPath);
    const second = seedIfEmpty(db2, seedPath);
    const row = db2.prepare("SELECT unassigned_reason FROM requests WHERE id = 'R101'").get() as {
      unassigned_reason: string | null;
    };
    db2.close();

    expect(second.seeded).toBe(false);
    expect(row.unassigned_reason).toBe("no_capacity");
  });
});
