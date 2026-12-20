import crypto from "node:crypto";
import type Database from "better-sqlite3";
import { assignRequests, type AssignableAgent, type AssignableRequest } from "./assign";
import type { Priority, Skill, UnassignedReason } from "./types";
import type { CreateRequestInput } from "./validation";

export interface AgentDto {
  id: string;
  name: string;
  skills: Skill[];
  capacityPoints: number;
  assignedEffort: number;
  remainingCapacity: number;
}

export interface QueueSnapshot {
  agents: AgentDto[];
  requests: AssignableRequest[];
}

interface AgentRow {
  id: string;
  name: string;
  capacity_points: number;
  assigned_effort: number;
}

interface SkillRow {
  agent_id: string;
  skill: Skill;
}

interface RequestRow {
  id: string;
  title: string;
  priority: Priority;
  created_at: string;
  skill: Skill;
  effort_points: number;
  assigned_agent_id: string | null;
  unassigned_reason: UnassignedReason | null;
}

export function getQueueSnapshot(db: Database.Database): QueueSnapshot {
  const agentRows = db
    .prepare(`
      SELECT
        a.id,
        a.name,
        a.capacity_points,
        COALESCE(SUM(r.effort_points), 0) AS assigned_effort
      FROM agents a
      LEFT JOIN requests r ON r.assigned_agent_id = a.id
      GROUP BY a.id, a.name, a.capacity_points
      ORDER BY a.id ASC
    `)
    .all() as AgentRow[];

  const skillRows = db
    .prepare("SELECT agent_id, skill FROM agent_skills ORDER BY skill ASC")
    .all() as SkillRow[];

  const skillsByAgent = new Map<string, Skill[]>();
  for (const row of skillRows) {
    const list = skillsByAgent.get(row.agent_id) ?? [];
    list.push(row.skill);
    skillsByAgent.set(row.agent_id, list);
  }

  const agents: AgentDto[] = agentRows.map((row) => ({
    id: row.id,
    name: row.name,
    skills: skillsByAgent.get(row.id) ?? [],
    capacityPoints: row.capacity_points,
    assignedEffort: row.assigned_effort,
    remainingCapacity: row.capacity_points - row.assigned_effort,
  }));

  const requestRows = db
    .prepare(`
      SELECT
        id,
        title,
        priority,
        created_at,
        skill,
        effort_points,
        assigned_agent_id,
        unassigned_reason
      FROM requests
      ORDER BY priority ASC, created_at ASC, id ASC
    `)
    .all() as RequestRow[];

  const requests: AssignableRequest[] = requestRows.map((row) => ({
    id: row.id,
    title: row.title,
    priority: row.priority,
    createdAt: row.created_at,
    skill: row.skill,
    effortPoints: row.effort_points,
    assignedAgentId: row.assigned_agent_id,
    unassignedReason: row.unassigned_reason,
  }));

  return { agents, requests };
}

export function createRequestRecord(db: Database.Database, input: CreateRequestInput): AssignableRequest {
  const createdAt = new Date().toISOString();

  const insertInTx = db.transaction(() => {
    const row = db
      .prepare(`
        SELECT COALESCE(
          MAX(CAST(SUBSTR(id, 2) AS INTEGER)),
          100
        ) AS max_num
        FROM requests
        WHERE id GLOB 'R[0-9]*'
      `)
      .get() as { max_num: number };

    const id = `R${row.max_num + 1}`;

    db.prepare(`
      INSERT INTO requests (
        id, title, priority, created_at, skill, effort_points, assigned_agent_id, unassigned_reason
      ) VALUES (
        @id, @title, @priority, @createdAt, @skill, @effortPoints, NULL, NULL
      )
    `).run({
      id,
      title: input.title,
      priority: input.priority,
      createdAt,
      skill: input.skill,
      effortPoints: input.effortPoints,
    });

    return id;
  });

  const id = insertInTx();

  return {
    id,
    title: input.title,
    priority: input.priority,
    createdAt,
    skill: input.skill,
    effortPoints: input.effortPoints,
    assignedAgentId: null,
    unassignedReason: null,
  };
}

export function runAssignmentTransaction(db: Database.Database): {
  assignedCount: number;
  unassignedIds: string[];
  snapshot: QueueSnapshot;
} {
  const updateStmt = db.prepare(`
    UPDATE requests
    SET assigned_agent_id = @assignedAgentId,
        unassigned_reason = @unassignedReason
    WHERE id = @id
      AND assigned_agent_id IS NULL
  `);

  const result = db.transaction(() => {
    const current = getQueueSnapshot(db);

    const assignableAgents: AssignableAgent[] = current.agents.map((a) => ({
      id: a.id,
      name: a.name,
      skills: a.skills,
      capacityPoints: a.capacityPoints,
      assignedEffort: a.assignedEffort,
    }));

    const outcome = assignRequests(assignableAgents, current.requests);

    for (const req of outcome.requests) {
      if (req.assignedAgentId !== null || req.unassignedReason !== null) {
        updateStmt.run({
          id: req.id,
          assignedAgentId: req.assignedAgentId,
          unassignedReason: req.unassignedReason as UnassignedReason | null,
        });
      }
    }

    return {
      assignedCount: outcome.assignedCount,
      unassignedIds: outcome.unassignedIds,
    };
  })();

  return {
    ...result,
    snapshot: getQueueSnapshot(db),
  };
}
