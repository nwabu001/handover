import type { Config, Context } from "@netlify/functions";
import { assertSameOrigin, json, readJson, route } from "../../server/http.ts";
import { createHandover } from "../../server/services.ts";

// POST /api/handovers — saves a new draft handover in Netlify Database and returns its private edit key once.
export default route(async (req, ctx) => {
  assertSameOrigin(req);
  const body = await readJson(req, 200_000);
  return json(await createHandover(body, ctx.ip), 201);
}) as (req: Request, ctx: Context) => Promise<Response>;

export const config: Config = { path: "/api/handovers", method: "POST" };
