import { getServerEnv } from "../env";
import { getOrFetchCached } from "../external/cache-service";

const TAVILY_SEARCH_URL = "https://api.tavily.com/search";
const TAVILY_TTL_SECONDS = 60 * 60; // 60 minutes

export interface BenchmarkCitation {
  title: string;
  url: string;
  snippet: string;
}

export interface TavilyBenchmarkResult {
  configured: boolean;
  query: string;
  answer?: string;
  citations: BenchmarkCitation[];
  cacheHit?: boolean;
}

interface TavilyApiResponse {
  answer?: string;
  results?: Array<{
    title?: string;
    url?: string;
    content?: string;
  }>;
}

export async function searchLiveBenchmarks(
  query: string,
  maxResults = 4
): Promise<TavilyBenchmarkResult> {
  const trimmed = query.trim();
  const { ai } = getServerEnv();

  if (!ai.tavilyApiKey || !trimmed) {
    return {
      configured: Boolean(ai.tavilyApiKey),
      query: trimmed,
      citations: [],
    };
  }

  const cacheKey = `ext:tavily:${trimmed.toLowerCase()}:${maxResults}`;
  try {
    const { data, cacheHit } = await getOrFetchCached<Omit<TavilyBenchmarkResult, "cacheHit">>(
      cacheKey,
      TAVILY_TTL_SECONDS,
      async () => {
        const res = await fetch(TAVILY_SEARCH_URL, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            api_key: ai.tavilyApiKey,
            query: trimmed,
            search_depth: "basic",
            include_answer: true,
            max_results: maxResults,
          }),
          signal: AbortSignal.timeout(7000),
        });

        if (!res.ok) {
          throw new Error(`Tavily HTTP ${res.status}`);
        }

        const body = (await res.json()) as TavilyApiResponse;
        const citations: BenchmarkCitation[] = (body.results ?? [])
          .filter((item) => item.title && item.url)
          .map((item) => ({
            title: item.title!,
            url: item.url!,
            snippet: (item.content ?? "").slice(0, 260),
          }));

        return {
          configured: true,
          query: trimmed,
          answer: body.answer,
          citations,
        };
      }
    );

    return { ...data, cacheHit };
  } catch {
    return {
      configured: true,
      query: trimmed,
      citations: [],
    };
  }
}
