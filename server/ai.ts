/**
 * Thin client for Claude through Netlify AI Gateway.
 *
 * On Netlify, the gateway injects ANTHROPIC_BASE_URL and ANTHROPIC_API_KEY
 * into every function, so no provider key is ever stored in this project.
 * (Setting your own ANTHROPIC_API_KEY would bypass the gateway, so don't.)
 *
 * Every call forces a tool call, so the model returns structured JSON that we
 * then validate ourselves.
 */
import { ApiError } from "./http.ts";

export const MODELS = {
  /** Fast enough to finish well inside the 30-second function limit. */
  primary: () => process.env.HANDOVER_MODEL || "claude-haiku-5-5",
  /** Used if the primary model is unavailable on the gateway. */
  fallback: () => process.env.HANDOVER_FALLBACK_MODEL || "claude-haiku-4-5",
};

export type AiFailure = "not_configured" | "rate_limited" | "credits" | "timeout" | "unavailable" | "bad_output";

export class AiError extends Error {
  constructor(public kind: AiFailure, message: string, public status?: number) {
    super(message);
  }
}

export interface ToolSpec {
  name: string;
  description: string;
  input_schema: Record<string, unknown>;
}

export interface AiRequest {
  system: string;
  user: string;
  tool: ToolSpec;
  maxTokens: number;
  timeoutMs: number;
  temperature?: number;
}

export interface AiResult<T> {
  data: T;
  model: string;
  usage?: { input_tokens?: number; output_tokens?: number };
}

type FetchLike = typeof fetch;
let fetchImpl: FetchLike = (...args) => fetch(...args);
export function setFetchForTests(f: FetchLike | undefined) {
  fetchImpl = f ?? ((...args) => fetch(...args));
}

function gatewayConfig() {
  const baseUrl = process.env.ANTHROPIC_BASE_URL;
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!baseUrl || !apiKey) {
    throw new AiError(
      "not_configured",
      "AI Gateway isn't available. Deploy the site to production once so Netlify can enable it.",
    );
  }
  return { baseUrl: baseUrl.replace(/\/+$/, ""), apiKey };
}

function isModelProblem(status: number, body: string): boolean {
  return (status === 404 || status === 400) && /model/i.test(body) && /(not[_ ]found|not supported|invalid|unknown|unavailable)/i.test(body);
}

async function callOnce<T>(req: AiRequest, model: string, deadline: number): Promise<AiResult<T>> {
  const { baseUrl, apiKey } = gatewayConfig();
  const remaining = deadline - Date.now();
  if (remaining < 1500) throw new AiError("timeout", "The AI took too long to answer.");

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), remaining);
  let res: Response;
  try {
    res = await fetchImpl(`${baseUrl}/v1/messages`, {
      method: "POST",
      signal: controller.signal,
      headers: {
        "content-type": "application/json",
        "x-api-key": apiKey,
        "anthropic-version": "2023-06-01",
      },
      body: JSON.stringify({
        model,
        max_tokens: req.maxTokens,
        temperature: req.temperature ?? 0.2,
        system: req.system,
        tools: [req.tool],
        tool_choice: { type: "tool", name: req.tool.name },
        messages: [{ role: "user", content: req.user }],
      }),
    });
  } catch (err) {
    if ((err as Error)?.name === "AbortError") throw new AiError("timeout", "The AI took too long to answer.");
    throw new AiError("unavailable", "We couldn't reach the AI service.");
  } finally {
    clearTimeout(timer);
  }

  if (!res.ok) {
    const body = await res.text().catch(() => "");
    if (isModelProblem(res.status, body)) throw new AiError("unavailable", `Model ${model} unavailable`, 404);
    if (res.status === 401 || res.status === 403) {
      throw new AiError(
        /credit|quota|limit|billing/i.test(body) ? "credits" : "not_configured",
        "AI Gateway refused the request.",
        res.status,
      );
    }
    if (res.status === 402) throw new AiError("credits", "AI usage limit reached for this site.", 402);
    if (res.status === 429) throw new AiError("rate_limited", "The AI service is busy.", 429);
    throw new AiError("unavailable", `AI service error ${res.status}`, res.status);
  }

  const payload = (await res.json().catch(() => null)) as {
    content?: Array<{ type: string; name?: string; input?: unknown; text?: string }>;
    usage?: AiResult<T>["usage"];
    stop_reason?: string;
  } | null;

  const toolUse = payload?.content?.find((b) => b.type === "tool_use" && b.name === req.tool.name);
  let data: unknown = toolUse?.input;
  if (data === undefined) {
    // Rare: the model answered in text. Try to recover a JSON object from it.
    const text = payload?.content?.filter((b) => b.type === "text").map((b) => b.text ?? "").join("\n") ?? "";
    data = extractJsonObject(text);
  }
  if (!data || typeof data !== "object") {
    throw new AiError("bad_output", "The AI returned something we couldn't read.");
  }
  return { data: data as T, model, usage: payload?.usage };
}

export function extractJsonObject(text: string): unknown {
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start === -1 || end <= start) return undefined;
  try {
    return JSON.parse(text.slice(start, end + 1));
  } catch {
    return undefined;
  }
}

/**
 * Calls the primary model; on a model-not-found error switches to the
 * fallback model, and on a transient error retries once if time allows.
 */
export async function generate<T>(req: AiRequest): Promise<AiResult<T>> {
  const deadline = Date.now() + req.timeoutMs;
  const models = [MODELS.primary(), MODELS.fallback()].filter((m, i, a) => a.indexOf(m) === i);
  let lastError: AiError | undefined;

  for (let attempt = 0; attempt < 3; attempt++) {
    const model = models[Math.min(attempt, models.length - 1)];
    try {
      return await callOnce<T>(req, model, deadline);
    } catch (err) {
      if (!(err instanceof AiError)) throw err;
      lastError = err;
      const retryable =
        (err.kind === "unavailable" && (err.status === undefined || err.status >= 500 || err.status === 404)) ||
        err.kind === "bad_output";
      if (!retryable || deadline - Date.now() < 4000) break;
      if (err.status !== 404) await new Promise((r) => setTimeout(r, 600));
    }
  }
  throw lastError ?? new AiError("unavailable", "AI unavailable");
}

/** Maps AI failures to friendly API errors. */
export function toApiError(err: unknown, action: string): ApiError {
  if (!(err instanceof AiError)) {
    return new ApiError(500, "server_error", "Something went wrong on our side. Please try again.");
  }
  switch (err.kind) {
    case "not_configured":
      return new ApiError(503, "ai_not_configured", `AI isn't switched on for this site yet, so we couldn't ${action}.`);
    case "credits":
      return new ApiError(503, "ai_paused", `The site's AI allowance is used up for now, so we couldn't ${action}.`);
    case "rate_limited":
      return new ApiError(429, "ai_busy", `Lots of people are using Handover right now. Wait a minute, then try to ${action} again.`);
    case "timeout":
      return new ApiError(504, "ai_timeout", `The AI took too long to ${action}. Try again, or shorten your notes.`);
    case "bad_output":
      return new ApiError(502, "ai_bad_output", `The AI gave an answer we couldn't use. Please try to ${action} again.`);
    default:
      return new ApiError(503, "ai_unavailable", `The AI service didn't respond, so we couldn't ${action}. Please try again.`);
  }
}
