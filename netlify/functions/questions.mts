import type { Config, Context } from "@netlify/functions";
import { ApiError, assertSameOrigin, json, readJson, route } from "../../server/http.ts";
import { listQuestions, updateQuestion } from "../../server/services.ts";

// GET /api/handovers/:slug/questions — the owner's "while you were away" log
// PATCH /api/handovers/:slug/questions/:id — mark seen, or add the owner's answer to the FAQ
export default route(async (req, ctx) => {
  const { slug, id } = ctx.params ?? {};
  if (req.method === "GET" && !id) return json(await listQuestions(req, slug));
  if (req.method === "PATCH" && id) {
    assertSameOrigin(req);
    const body = await readJson(req, 8_000);
    return json(await updateQuestion(req, slug, id, body));
  }
  throw new ApiError(405, "method_not_allowed", "Method not allowed.");
}) as (req: Request, ctx: Context) => Promise<Response>;

export const config: Config = {
  path: ["/api/handovers/:slug/questions", "/api/handovers/:slug/questions/:id"],
  method: ["GET", "PATCH"],
};
