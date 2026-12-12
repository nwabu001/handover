import type { Config, Context } from "@netlify/functions";
import { db } from "../../server/db.ts";
import { MODELS } from "../../server/ai.ts";
import { json, route } from "../../server/http.ts";

// GET /api/health — confirms the database answers and AI Gateway variables are present. Reveals no secrets.
export default route(async () => {
  let database = "ok";
  try {
    const rows = await db().sql<{ n: number }>`SELECT count(*)::int AS n FROM handovers WHERE is_demo`;
    if (!rows[0] || rows[0].n < 1) database = "missing sample data";
  } catch {
    database = "unreachable";
  }
  const aiGateway = process.env.ANTHROPIC_BASE_URL && process.env.ANTHROPIC_API_KEY ? "configured" : "missing";
  const ok = database === "ok" && aiGateway === "configured";
  return json({ ok, database, aiGateway, model: MODELS.primary() }, ok ? 200 : 503);
}) as (req: Request, ctx: Context) => Promise<Response>;

export const config: Config = { path: "/api/health", method: "GET" };
