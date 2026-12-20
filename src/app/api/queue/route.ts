import { NextResponse } from "next/server";
import { io } from "next/cache";
import { getDb } from "@/lib/db";
import { getQueueSnapshot } from "@/lib/queue-repo";

export async function GET() {
  // better-sqlite3 is synchronous, so Cache Components can't see the IO on its own.
  // Without this the handler would be prerendered into a stale snapshot at build time.
  await io();
  try {
    const db = getDb();
    const snapshot = getQueueSnapshot(db);
    return NextResponse.json(snapshot, { status: 200 });
  } catch (err) {
    console.error("GET /api/queue failed:", err);
    return NextResponse.json({ error: "Failed to load queue." }, { status: 500 });
  }
}
