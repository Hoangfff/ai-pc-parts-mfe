import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import type { AgentMfeContext } from "../../../../lib/ai/system-prompt";
import {
  dbClearAgentSession,
  dbGetAgentSession,
  dbListAgentSessions,
  dbSaveAgentSession,
} from "../../../../lib/db/agent-session-store";

export const dynamic = "force-dynamic";

const SaveSessionSchema = z.object({
  sessionId: z.string().min(1).max(80).optional(),
  messages: z.array(z.unknown()),
  context: z.record(z.string(), z.unknown()).optional(),
});

export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl;
  if (searchParams.get("list") === "true") {
    const sessions = await dbListAgentSessions(25);
    return NextResponse.json({ sessions });
  }
  const sessionId = searchParams.get("sessionId") ?? undefined;
  const session = await dbGetAgentSession(sessionId);
  return NextResponse.json({ session });
}

export async function PUT(request: NextRequest) {
  try {
    const json = await request.json();
    const parsed = SaveSessionSchema.safeParse(json);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid session payload", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const session = await dbSaveAgentSession({
      sessionId: parsed.data.sessionId,
      messages: parsed.data.messages,
      context: parsed.data.context as AgentMfeContext | undefined,
    });
    return NextResponse.json({ session });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to save agent session";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}

export async function DELETE(request: NextRequest) {
  const sessionId = request.nextUrl.searchParams.get("sessionId") ?? undefined;
  const session = await dbClearAgentSession(sessionId);
  return NextResponse.json({ session });
}
