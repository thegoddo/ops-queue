export type Skills = "api" | "ui" | "data" | "security";
export type Priority = 1 | 2 | 3;
export type UnassignedReason = "no_matching_skill" | "no_capacity";

export interface SeedAgent {
    id: string;
    name: string;
    skills: Skills[];
    capacity: number;
}

export interface SeedRequest {
    id: string;
    title: string;
    priority: Priority;
    createdAt: string;
    skills: Skills[];
    effortPoints: number;
}

export interface SeedData {
    agents: SeedAgent[];
    requests: SeedRequest[];
}

export interface RequestRecord {
    id: string;
    title: string;
    priority: Priority;
    createdAt: string;
    skill: Skills;
    effortPoints: number;
    assignedAgentId: string | null;
    unassignedReason: UnassignedReason | null;
}