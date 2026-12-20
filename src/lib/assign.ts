import type { Priority, Skill, UnassignedReason } from "./types";

export interface AssignableAgent {
  id: string;
  name: string;
  skills: Skill[];
  capacityPoints: number;
  assignedEffort: number; // already-assigned effort across all requests
}

export interface AssignableRequest {
  id: string;
  title: string;
  priority: Priority;
  createdAt: string;
  skill: Skill;
  effortPoints: number;
  assignedAgentId: string | null;
  unassignedReason: UnassignedReason | null;
}

export interface AssignmentSummary {
  assignedCount: number;
  unassignedIds: string[];
  requests: AssignableRequest[];
}

export function assignRequests(
  agents: AssignableAgent[],
  requests: AssignableRequest[],
): AssignmentSummary {
  const remainingByAgent = new Map<string, number>();
  for (const agent of agents) {
    remainingByAgent.set(agent.id, agent.capacityPoints - agent.assignedEffort);
  }

  const byId = new Map<string, AssignableRequest>(
    requests.map((r) => [r.id, { ...r }]),
  );

  // Process only unassigned requests in deterministic order
  const pending = requests
    .filter((r) => r.assignedAgentId === null)
    .sort((a, b) => {
      if (a.priority !== b.priority) return a.priority - b.priority;
      if (a.createdAt !== b.createdAt) return a.createdAt.localeCompare(b.createdAt);
      return a.id.localeCompare(b.id);
    });

  let assignedCount = 0;

  for (const item of pending) {
    const skillAgents = agents.filter((a) => a.skills.includes(item.skill));
    if (skillAgents.length === 0) {
      byId.set(item.id, {
        ...item,
        assignedAgentId: null,
        unassignedReason: "no_matching_skill" satisfies UnassignedReason,
      });
      continue;
    }

    // Eligible agents have enough remaining capacity for effortPoints
    const eligible = skillAgents
      .map((agent) => {
        const before = remainingByAgent.get(agent.id) ?? 0;
        const after = before - item.effortPoints;
        return { agent, after };
      })
      .filter((entry) => entry.after >= 0)
      .sort((a, b) => {
        // Most remaining capacity AFTER assignment; tie-break by lowest agent ID
        if (b.after !== a.after) return b.after - a.after;
        return a.agent.id.localeCompare(b.agent.id);
      });

    if (eligible.length === 0) {
      byId.set(item.id, {
        ...item,
        assignedAgentId: null,
        unassignedReason: "no_capacity" satisfies UnassignedReason,
      });
      continue;
    }

    const winner = eligible[0];
    remainingByAgent.set(winner.agent.id, winner.after);
    assignedCount += 1;

    byId.set(item.id, {
      ...item,
      assignedAgentId: winner.agent.id,
      unassignedReason: null,
    });
  }

  const finalRequests = requests.map((r) => byId.get(r.id)!);
  const unassignedIds = finalRequests
    .filter((r) => r.assignedAgentId === null)
    .map((r) => r.id);

  return { assignedCount, unassignedIds, requests: finalRequests };
}
