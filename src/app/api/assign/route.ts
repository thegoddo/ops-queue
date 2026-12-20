import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { runAssignmentTransaction } from "@/lib/queue-repo";

export async function POST() {
  try {
    const db = getDb();
    const result = runAssignmentTransaction(db);
    return NextResponse.json(
      {
        assignedCount: result.assignedCount,
        unassignedIds: result.unassignedIds,
        agents: result.snapshot.agents,
        requests: result.snapshot.requests,
      },
      { status: 200 },
    );
  } catch (err) {
    console.error("POST /api/assign failed:", err);
    return NextResponse.json({ error: "Failed to run assignment." }, { status: 500 });
  }
}
