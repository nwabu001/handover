import { NetlifyDB } from "@netlify/database-dev";
import { setFetchForTests } from "../server/ai.ts";
import { setDatabaseForTests } from "../server/db.ts";

export async function startTestDatabase() {
  const db = new NetlifyDB({ logger: () => {} });
  const connectionString = await db.start();
  const applied = await db.applyMigrations("./netlify/database/migrations");
  process.env.NETLIFY_DB_URL = connectionString;
  setDatabaseForTests(undefined);
  return {
    db,
    connectionString,
    applied,
    async stop() {
      const { db: getDb } = await import("../server/db.ts");
      await getDb().pool.end().catch(() => {});
      setDatabaseForTests(undefined);
      await db.stop();
    },
  };
}

export function setGateway() {
  process.env.ANTHROPIC_BASE_URL = "https://gateway.test/anthropic";
  process.env.ANTHROPIC_API_KEY = "test-key";
}

type Reply = { status?: number; tool?: Record<string, unknown>; text?: string; body?: string; delayMs?: number };

/** Fakes the Anthropic Messages API behind AI Gateway. Returns the captured requests. */
export function mockGateway(replies: Reply[] | ((body: any) => Reply)) {
  const calls: any[] = [];
  let i = 0;
  setFetchForTests((async (_url: string, init: RequestInit) => {
    const body = JSON.parse(String(init.body));
    calls.push({ url: _url, body, headers: init.headers });
    const reply = typeof replies === "function" ? replies(body) : replies[Math.min(i++, replies.length - 1)];
    if (reply.delayMs) {
      await new Promise((resolve, reject) => {
        const t = setTimeout(resolve, reply.delayMs);
        init.signal?.addEventListener("abort", () => {
          clearTimeout(t);
          const e = new Error("aborted");
          e.name = "AbortError";
          reject(e);
        });
      });
    }
    if (reply.status && reply.status >= 400) {
      return new Response(reply.body ?? JSON.stringify({ error: { message: "nope" } }), { status: reply.status });
    }
    const content = reply.tool
      ? [{ type: "tool_use", id: "tu_1", name: body.tools[0].name, input: reply.tool }]
      : [{ type: "text", text: reply.text ?? "" }];
    return Response.json({ content, usage: { input_tokens: 10, output_tokens: 10 }, stop_reason: "tool_use" });
  }) as unknown as typeof fetch);
  return calls;
}

export function req(method: string, path: string, opts: { body?: unknown; key?: string; origin?: string } = {}) {
  const headers: Record<string, string> = { host: "handover.test" };
  if (opts.body !== undefined) headers["content-type"] = "application/json";
  if (opts.key) headers["x-edit-key"] = opts.key;
  if (opts.origin) headers.origin = opts.origin;
  return new Request(`https://handover.test${path}`, {
    method,
    headers,
    body: opts.body === undefined ? undefined : JSON.stringify(opts.body),
  });
}

export const ctx = (params: Record<string, string> = {}, ip = "203.0.113.7") => ({ params, ip }) as any;
