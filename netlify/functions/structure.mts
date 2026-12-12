import type { Config, Context } from "@netlify/functions";
import { assertSameOrigin, json, readJson, route } from "../../server/http.ts";
import { structureNotes } from "../../server/services.ts";

// POST /api/structure — turns pasted notes into a structured handover with Claude via Netlify AI Gateway.
export default route(async (req, ctx) => {
  assertSameOrigin(req);
  const body = await readJson(req, 120_000);
  return json(await structureNotes(body, ctx.ip));
}) as (req: Request, ctx: Context) => Promise<Response>;

export const config: Config = {
  path: "/api/structure",
  method: "POST",
  rateLimit: { windowLimit: 6, windowSize: 60, aggregateBy: ["ip", "domain"] },
};
