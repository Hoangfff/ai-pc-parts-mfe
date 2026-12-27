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
import { resolveRequestIdentity } from "../../../../lib/auth/auth-service";
import { dbSaveAgentSession } from "../../../../lib/db/agent-session-store";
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
  autoExecute: z.boolean().optional(),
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

    const identity = await resolveRequestIdentity(request, parsed.data.sessionId);
    const sessionId = identity.sessionId;
    const userId = identity.userId;

    const [modelMessages, cartSnapshot, activeBuild] = await Promise.all([
      normalizeIncomingMessages(parsed.data.messages),
      getCartSnapshot(userId).catch(() => undefined),
      getActiveBuild(userId, sessionId).catch(() => undefined),
    ]);

    if (modelMessages.length === 0) {
      return NextResponse.json({ error: "No valid chat messages supplied" }, { status: 400 });
    }

    const rawUiMessages = parsed.data.messages as UIMessage[];
    const mfeContext = (parsed.data.context ?? {}) as AgentMfeContext & {
      streamStatus?: "streaming" | "ready";
    };

    // Durable Persistence Step 1: persist the user's new question BEFORE streaming starts
    await dbSaveAgentSession({
      userId,
      sessionId,
      messages: rawUiMessages,
      context: {
        ...mfeContext,
        streamStatus: "streaming",
      },
    }).catch(() => {
      // Non-blocking safeguard
    });

    const autoExecute = parsed.data.autoExecute === true;

    const system = buildCelesteSystemPrompt({
      mfeContext,
      cartSnapshot,
      activeBuild,
      autoExecute,
    });

    const result = streamText({
      model: resolved.model,
      system,
      messages: modelMessages,
      tools: createCelesteTools({ userId, sessionId, autoExecute }),
      stopWhen: stepCountIs(10),
    });

    // Durable Persistence Step 2: keep consuming stream on the server even if the client disconnects
    void result.consumeStream();

    return result.toUIMessageStreamResponse({
      originalMessages: rawUiMessages,
      onFinish: async ({ messages: finalMessages }) => {
        await dbSaveAgentSession({
          userId,
          sessionId,
          messages: finalMessages,
          context: {
            ...mfeContext,
            streamStatus: "ready",
          },
        }).catch((saveErr) => {
          console.error("[Celeste Durable Session Save Error]", saveErr);
        });
      },
      headers: {
        "X-Celeste-Model": resolved.modelId,
        "X-Celeste-Mode": resolved.mode,
      },
      onError: (error) => {
        const raw = error instanceof Error ? error.message : String(error);
        console.error(`[Celeste Agent Error][${resolved.modelId}]`, error);
        if (raw.includes("429") || raw.includes("RESOURCE_EXHAUSTED") || raw.includes("quota")) {
          return `Model ${resolved.modelId} đã tạm vượt hạn mức Free Tier (429). Hãy đợi 1 phút hoặc chuyển giữa Fast/Deep mode.`;
        }
        if (raw.includes("404") || raw.includes("NOT_FOUND") || raw.includes("no longer available")) {
          return `Model ${resolved.modelId} không khả dụng (404). Vui lòng kiểm tra AI_DEFAULT_MODEL / AI_DEEP_MODEL trong .env.local.`;
        }
        if (raw.includes("401") || raw.includes("403") || raw.includes("API_KEY_INVALID")) {
          return "API Key Google Gemini không hợp lệ hoặc thiếu quyền (401/403). Vui lòng kiểm tra GOOGLE_GENERATIVE_AI_API_KEY.";
        }
        return `Lỗi AI Agent (${resolved.modelId}): ${raw.slice(0, 220)}`;
      },
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to run AI agent";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
