import { describe, expect, it } from "bun:test";
import { assignRequests, type AssignableAgent, type AssignableRequest } from "../src/lib/assign";

const baseAgents = (): AssignableAgent[] => [
  { id: "A1", name: "Anika", skills: ["api", "ui"], capacityPoints: 4, assignedEffort: 0 },
  { id: "A2", name: "Dev", skills: ["api", "data"], capacityPoints: 5, assignedEffort: 0 },
  { id: "A3", name: "Mira", skills: ["ui", "data"], capacityPoints: 3, assignedEffort: 0 },
];

const makeReq = (overrides: Partial<AssignableRequest> & { id: string }): AssignableRequest => ({
  title: "Test request",
  priority: 2,
  createdAt: "2026-11-10T09:00:00Z",
  skill: "api",
  effortPoints: 1,
  assignedAgentId: null,
  unassignedReason: null,
  ...overrides,
});

describe("assignRequests", () => {
  it("records no_matching_skill when no agent has the required skill", () => {
    const reqs = [makeReq({ id: "R1", skill: "security", effortPoints: 1 })];
    const res = assignRequests(baseAgents(), reqs);

    expect(res.assignedCount).toBe(0);
    expect(res.requests[0].assignedAgentId).toBeNull();
    expect(res.requests[0].unassignedReason).toBe("no_matching_skill");
  });

  it("records no_capacity when skill matches but no agent has enough remaining capacity", () => {
    const agents = baseAgents().map((a) => ({ ...a, assignedEffort: a.capacityPoints }));
    const reqs = [makeReq({ id: "R1", skill: "api", effortPoints: 1 })];
    const res = assignRequests(agents, reqs);

    expect(res.assignedCount).toBe(0);
    expect(res.requests[0].unassignedReason).toBe("no_capacity");
  });

  it("picks the agent with most capacity remaining after assignment, breaking ties by lowest ID", () => {
    // R101: api, effort 3 -> A1 has 4-3=1 left, A2 has 5-3=2 left => A2 wins
    const r101 = makeReq({ id: "R101", priority: 1, skill: "api", effortPoints: 3 });
    const res1 = assignRequests(baseAgents(), [r101]);
    expect(res1.requests[0].assignedAgentId).toBe("A2");

    // Tie test: A1 (cap 4, used 1 -> rem 3) and A2 (cap 5, used 2 -> rem 3) both leave 1 for effort 2 => A1 wins
    const tiedAgents: AssignableAgent[] = [
      { id: "A1", name: "Anika", skills: ["api"], capacityPoints: 4, assignedEffort: 1 },
      { id: "A2", name: "Dev", skills: ["api"], capacityPoints: 5, assignedEffort: 2 },
    ];
    const res2 = assignRequests(tiedAgents, [makeReq({ id: "R2", skill: "api", effortPoints: 2 })]);
    expect(res2.requests[0].assignedAgentId).toBe("A1");
  });

  it("is idempotent on a second run with no changes and never mutates existing assignments", () => {
    const agents = baseAgents();
    const initial = [
      makeReq({ id: "R1", priority: 1, skill: "api", effortPoints: 3 }),
      makeReq({ id: "R2", priority: 1, skill: "security", effortPoints: 1 }),
    ];

    const firstRun = assignRequests(agents, initial);
    const agentsAfterFirst: AssignableAgent[] = agents.map((a) => ({
      ...a,
      assignedEffort: firstRun.requests
        .filter((r) => r.assignedAgentId === a.id)
        .reduce((sum, r) => sum + r.effortPoints, 0),
    }));

    const secondRun = assignRequests(agentsAfterFirst, firstRun.requests);

    expect(secondRun.assignedCount).toBe(0);
    expect(secondRun.requests).toEqual(firstRun.requests);
  });
});
