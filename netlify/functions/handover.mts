import type { Config, Context } from "@netlify/functions";
import { ApiError, assertSameOrigin, json, readJson, route } from "../../server/http.ts";
import { deleteHandover, getHandover, patchHandover } from "../../server/services.ts";

// GET / PATCH / DELETE /api/handovers/:slug
export default route(async (req, ctx) => {
  const slug = ctx.params?.slug;
  switch (req.method) {
    case "GET":
      return json(await getHandover(req, slug));
    case "PATCH": {
      assertSameOrigin(req);
      const body = await readJson(req, 200_000);
      return json(await patchHandover(req, slug, body));
    }
    case "DELETE":
      assertSameOrigin(req);
      return json(await deleteHandover(req, slug));
    default:
      throw new ApiError(405, "method_not_allowed", "Method not allowed.");
  }
}) as (req: Request, ctx: Context) => Promise<Response>;

export const config: Config = { path: "/api/handovers/:slug", method: ["GET", "PATCH", "DELETE"] };
