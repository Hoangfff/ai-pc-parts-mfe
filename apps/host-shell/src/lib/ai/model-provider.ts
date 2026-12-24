import { createGoogleGenerativeAI } from "@ai-sdk/google";
import type { LanguageModel } from "ai";
import { getServerEnv } from "../env";

export type AgentReasoningMode = "fast" | "deep";

export interface ResolvedModelResult {
  ready: true;
  providerName: "google-ai-studio";
  modelId: string;
  mode: AgentReasoningMode;
  model: LanguageModel;
}

export interface UnconfiguredModelResult {
  ready: false;
  reason: string;
  hint: string;
}

export function resolveAgentModel(
  mode: AgentReasoningMode = "fast"
): ResolvedModelResult | UnconfiguredModelResult {
  const { ai } = getServerEnv();
  const modelId = mode === "deep" ? ai.deepModel : ai.defaultModel;

  if (ai.googleApiKey) {
    const google = createGoogleGenerativeAI({
      apiKey: ai.googleApiKey,
    });
    return {
      ready: true,
      providerName: "google-ai-studio",
      modelId,
      mode,
      model: google(modelId),
    };
  }

  return {
    ready: false,
    reason: "GOOGLE_GENERATIVE_AI_API_KEY is not configured in apps/host-shell/.env.local.",
    hint: "Get a free Gemini API key at https://aistudio.google.com/apikey and set GOOGLE_GENERATIVE_AI_API_KEY in apps/host-shell/.env.local, then restart host-shell.",
  };
}
