import type {
  AskResult,
  CatchupDigest,
  HandoverContent,
  HandoverMeta,
  HandoverStatus,
  OwnerHandover,
  PublicHandover,
  QuestionRecord,
} from "../../shared/schema.ts";

export class ApiRequestError extends Error {
  constructor(public status: number, public code: string, message: string, public details?: Record<string, string>) {
    super(message);
  }
}

async function call<T>(path: string, init: RequestInit & { key?: string | null; timeoutMs?: number } = {}): Promise<T> {
  const headers: Record<string, string> = { accept: "application/json" };
  if (init.body) headers["content-type"] = "application/json";
  if (init.key) headers["x-edit-key"] = init.key;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), init.timeoutMs ?? 40_000);
  let res: Response;
  try {
    res = await fetch(path, { ...init, headers, signal: controller.signal });
  } catch (err) {
    if ((err as Error).name === "AbortError") {
      throw new ApiRequestError(0, "timeout", "This is taking longer than expected. Check your connection and try again.");
    }
    throw new ApiRequestError(0, "offline", "We couldn't reach Handover. Check your connection and try again.");
  } finally {
    clearTimeout(timer);
  }
  const data = (await res.json().catch(() => null)) as any;
  if (!res.ok) {
    const e = data?.error;
    if (res.status === 429 && !e) {
      throw new ApiRequestError(429, "rate_limited", "That's a lot of requests in a short time. Wait a minute and try again.");
    }
    throw new ApiRequestError(res.status, e?.code ?? "error", e?.message ?? "Something went wrong. Please try again.", e?.details);
  }
  return data as T;
}

const enc = encodeURIComponent;

export const api = {
  structure: (meta: HandoverMeta, notes: string, existing?: HandoverContent) =>
    call<{ content: HandoverContent; secretsRemoved: number }>("/api/structure", {
      method: "POST",
      body: JSON.stringify({ meta, notes, existing }),
      timeoutMs: 45_000,
    }),
  create: (meta: HandoverMeta, content: HandoverContent | null, website: string) =>
    call<{ slug: string; key: string; handover: OwnerHandover }>("/api/handovers", {
      method: "POST",
      body: JSON.stringify({ meta, content, website }),
    }),
  get: (slug: string, key?: string | null) =>
    call<{ role: "owner"; handover: OwnerHandover } | { role: "viewer"; handover: PublicHandover }>(
      `/api/handovers/${enc(slug)}`,
      { key },
    ),
  update: (slug: string, key: string, patch: { meta?: HandoverMeta; content?: HandoverContent; status?: HandoverStatus }) =>
    call<{ handover: OwnerHandover }>(`/api/handovers/${enc(slug)}`, { method: "PATCH", key, body: JSON.stringify(patch) }),
  remove: (slug: string, key: string) => call<{ deleted: true }>(`/api/handovers/${enc(slug)}`, { method: "DELETE", key }),
  ask: (slug: string, question: string, asker: string, history: Array<{ q: string; a: string }>, key?: string | null) =>
    call<AskResult>(`/api/handovers/${enc(slug)}/ask`, {
      method: "POST",
      key,
      body: JSON.stringify({ question, asker, history }),
      timeoutMs: 30_000,
    }),
  questions: (slug: string, key: string | null) =>
    call<{ questions: QuestionRecord[]; catchup: CatchupDigest | null }>(`/api/handovers/${enc(slug)}/questions`, { key }),
  markSeen: (slug: string, key: string, id: string | "all", seen = true) =>
    call<{ ok: true }>(`/api/handovers/${enc(slug)}/questions/${enc(id)}`, { method: "PATCH", key, body: JSON.stringify({ seen }) }),
  teach: (slug: string, key: string, id: string, answer: string) =>
    call<{ ok: true; content: HandoverContent }>(`/api/handovers/${enc(slug)}/questions/${enc(id)}`, {
      method: "PATCH",
      key,
      body: JSON.stringify({ addToFaq: answer }),
    }),
  catchup: (slug: string, key: string | null) =>
    call<CatchupDigest>(`/api/handovers/${enc(slug)}/catchup`, { method: "POST", key, timeoutMs: 35_000 }),
};
