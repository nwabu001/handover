import type { Config, Context } from "@netlify/functions";
import { assertSameOrigin, json, readJson, route } from "../../server/http.ts";
import { ask } from "../../server/services.ts";

// POST /api/handovers/:slug/ask — answers a colleague's question from the handover only, and logs it for the owner.
export default route(async (req, ctx) => {
  assertSameOrigin(req);
  const body = await readJson(req, 12_000);
  return json(await ask(req, ctx.params?.slug, body, ctx.ip));
}) as (req: Request, ctx: Context) => Promise<Response>;

export const config: Config = {
  path: "/api/handovers/:slug/ask",
  method: "POST",
  rateLimit: { windowLimit: 15, windowSize: 60, aggregateBy: ["ip", "domain"] },
};
