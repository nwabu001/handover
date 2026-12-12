import type { Config, Context } from "@netlify/functions";
import { assertSameOrigin, json, route } from "../../server/http.ts";
import { catchup } from "../../server/services.ts";

// POST /api/handovers/:slug/catchup — AI summary of everything colleagues asked while the owner was away.
export default route(async (req, ctx) => {
  assertSameOrigin(req);
  return json(await catchup(req, ctx.params?.slug));
}) as (req: Request, ctx: Context) => Promise<Response>;

export const config: Config = { path: "/api/handovers/:slug/catchup", method: "POST" };
