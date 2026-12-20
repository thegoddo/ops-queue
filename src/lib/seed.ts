import fs from "node:fs";
import path from "node:path";
import type Database from "better-sqlite3";
import type { SeedData } from "./types";

export function ensureSchema(db: Database.Database): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS agents (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      capacity_points INTEGER NOT NULL CHECK (capacity_points >= 0)
    );

    CREATE TABLE IF NOT EXISTS agent_skills (
      agent_id TEXT NOT NULL REFERENCES agents(id) ON DELETE CASCADE,
      skill TEXT NOT NULL CHECK (skill IN ('api', 'ui', 'data', 'security')),
      PRIMARY KEY (agent_id, skill)
    );

    CREATE TABLE IF NOT EXISTS requests (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL CHECK (length(title) BETWEEN 3 AND 120),
      priority INTEGER NOT NULL CHECK (priority IN (1, 2, 3)),
      created_at TEXT NOT NULL,
      skill TEXT NOT NULL CHECK (skill IN ('api', 'ui', 'data', 'security')),
      effort_points INTEGER NOT NULL CHECK (effort_points BETWEEN 1 AND 5),
      assigned_agent_id TEXT REFERENCES agents(id),
      unassigned_reason TEXT CHECK (unassigned_reason IN ('no_matching_skill', 'no_capacity'))
    );

    CREATE INDEX IF NOT EXISTS idx_requests_queue
      ON requests (assigned_agent_id, priority, created_at, id);
  `);
}

export function loadSeedData(seedPath = path.join(process.cwd(), "data", "seed.json")): SeedData {
  const raw = fs.readFileSync(seedPath, "utf8");
  const parsed = JSON.parse(raw) as SeedData;

  if (!Array.isArray(parsed.agents) || !Array.isArray(parsed.requests)) {
    throw new Error("Invalid seed.json: expected agents and requests arrays.");
  }

  return parsed;
}

export function seedIfEmpty(
  db: Database.Database,
  seedPath = path.join(process.cwd(), "data", "seed.json"),
): { seeded: boolean; agentsCount: number; requestsCount: number } {
  ensureSchema(db);

  const existingAgents = db.prepare("SELECT COUNT(*) AS count FROM agents").get() as { count: number };
  if (existingAgents.count > 0) {
    const existingRequests = db.prepare("SELECT COUNT(*) AS count FROM requests").get() as { count: number };
    return {
      seeded: false,
      agentsCount: existingAgents.count,
      requestsCount: existingRequests.count,
    };
  }

  const seed = loadSeedData(seedPath);

  const insertAgent = db.prepare(
    "INSERT INTO agents (id, name, capacity_points) VALUES (@id, @name, @capacityPoints)",
  );
  const insertSkill = db.prepare(
    "INSERT INTO agent_skills (agent_id, skill) VALUES (@agentId, @skill)",
  );
  const insertRequest = db.prepare(`
    INSERT INTO requests (
      id, title, priority, created_at, skill, effort_points, assigned_agent_id, unassigned_reason
    ) VALUES (
      @id, @title, @priority, @createdAt, @skill, @effortPoints, NULL, NULL
    )
  `);

  const runSeed = db.transaction(() => {
    for (const agent of seed.agents) {
      insertAgent.run(agent);
      for (const skill of agent.skills) {
        insertSkill.run({ agentId: agent.id, skill });
      }
    }

    for (const req of seed.requests) {
      insertRequest.run(req);
    }
  });

  runSeed();

  return {
    seeded: true,
    agentsCount: seed.agents.length,
    requestsCount: seed.requests.length,
  };
}
