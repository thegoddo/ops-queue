import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { createRequestRecord } from "@/lib/queue-repo";
import { createRequestSchema } from "@/lib/validation";

export async function POST(req: Request) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Malformed JSON body." }, { status: 400 });
  }

  const parsed = createRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: "Invalid request payload.",
        details: parsed.error.flatten().fieldErrors,
      },
      { status: 400 },
    );
  }

  try {
    const db = getDb();
    const created = createRequestRecord(db, parsed.data);
    return NextResponse.json({ request: created }, { status: 201 });
  } catch (err) {
    console.error("POST /api/requests failed:", err);
    return NextResponse.json({ error: "Failed to create request." }, { status: 500 });
  }
}
