import {
  convertToModelMessages,
  stepCountIs,
  streamText,
  type ModelMessage,
  type UIMessage,
} from "ai";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { resolveAgentModel, type AgentReasoningMode } from "../../../../lib/ai/model-provider";
import {
  buildCelesteSystemPrompt,
  type AgentMfeContext,
} from "../../../../lib/ai/system-prompt";
import { createCelesteTools } from "../../../../lib/ai/tools";
import { getActiveBuild, getCartSnapshot } from "../../../../lib/server-store";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const ContextSchema = z
  .object({
    currentZone: z.enum(["home", "shopping", "builder", "checkout", "profile"]).optional(),
    pathname: z.string().optional(),
    activeCategory: z.string().optional(),
    activeSubcategory: z.string().optional(),
    viewedProductTitle: z.string().optional(),
    viewedProductId: z.string().optional(),
    cartCount: z.number().optional(),
  })
  .optional();

const ChatRequestSchema = z.object({
  messages: z.array(z.unknown()).min(1, "messages array cannot be empty"),
  context: ContextSchema,
  mode: z.enum(["fast", "deep"]).optional(),
  sessionId: z.string().optional(),
});

async function normalizeIncomingMessages(rawMessages: unknown[]): Promise<ModelMessage[]> {
  const hasUiParts = rawMessages.some(
    (m) => typeof m === "object" && m !== null && Array.isArray((m as { parts?: unknown }).parts)
  );

  if (hasUiParts) {
    return convertToModelMessages(rawMessages as UIMessage[]);
  }

  return rawMessages
    .filter(
      (m): m is { role: "user" | "assistant" | "system"; content: string } =>
        typeof m === "object" &&
        m !== null &&
        typeof (m as { content?: unknown }).content === "string" &&
        ((m as { role?: unknown }).role === "user" ||
          (m as { role?: unknown }).role === "assistant" ||
          (m as { role?: unknown }).role === "system")
    )
    .map((m) => ({ role: m.role, content: m.content }));
}

export async function POST(request: NextRequest) {
  try {
    const json = await request.json();
    const parsed = ChatRequestSchema.safeParse(json);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error: "Invalid chat request payload",
          details: parsed.error.flatten(),
        },
        { status: 400 }
      );
    }

    const mode: AgentReasoningMode = parsed.data.mode ?? "fast";
    const resolved = resolveAgentModel(mode);
    if (!resolved.ready) {
      return NextResponse.json(
        {
          code: "AI_PROVIDER_UNCONFIGURED",
          error: resolved.reason,
          hint: resolved.hint,
        },
        { status: 503 }
      );
    }

    const [modelMessages, cartSnapshot, activeBuild] = await Promise.all([
      normalizeIncomingMessages(parsed.data.messages),
      getCartSnapshot().catch(() => undefined),
      getActiveBuild().catch(() => undefined),
    ]);

    if (modelMessages.length === 0) {
      return NextResponse.json({ error: "No valid chat messages supplied" }, { status: 400 });
    }

    const system = buildCelesteSystemPrompt({
      mfeContext: parsed.data.context as AgentMfeContext | undefined,
      cartSnapshot,
      activeBuild,
    });

    const result = streamText({
      model: resolved.model,
      system,
      messages: modelMessages,
      tools: createCelesteTools(),
      stopWhen: stepCountIs(5),
    });

    return result.toUIMessageStreamResponse({
      headers: {
        "X-Celeste-Model": resolved.modelId,
        "X-Celeste-Mode": resolved.mode,
      },
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to run AI agent";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
