export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
    public details?: Record<string, string>,
  ) {
    super(message);
  }
}

const BASE_HEADERS = {
  "content-type": "application/json; charset=utf-8",
  "cache-control": "no-store",
};

export function json(data: unknown, status = 200, extra: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(data), { status, headers: { ...BASE_HEADERS, ...extra } });
}

export function errorResponse(err: unknown): Response {
  if (err instanceof ApiError) {
    const headers: Record<string, string> = {};
    if (err.status === 429) headers["retry-after"] = "60";
    return json({ error: { code: err.code, message: err.message, details: err.details } }, err.status, headers);
  }
  console.error("[handover] unexpected error", err);
  return json(
    { error: { code: "server_error", message: "Something went wrong on our side. Please try again." } },
    500,
  );
}

/** Wraps a handler so thrown ApiErrors become JSON responses. */
export function route(handler: (req: Request, ctx: RouteContext) => Promise<Response>) {
  return async (req: Request, ctx: RouteContext): Promise<Response> => {
    try {
      return await handler(req, ctx);
    } catch (err) {
      return errorResponse(err);
    }
  };
}

export interface RouteContext {
  ip?: string;
  params?: Record<string, string>;
}

export async function readJson(req: Request, maxBytes: number): Promise<Record<string, unknown>> {
  const type = req.headers.get("content-type") ?? "";
  if (!type.includes("application/json")) {
    throw new ApiError(415, "bad_content_type", "Send JSON.");
  }
  const declared = Number(req.headers.get("content-length") ?? "0");
  if (declared > maxBytes) throw new ApiError(413, "too_large", "That's more than we can take in one go.");
  const text = await req.text();
  if (new TextEncoder().encode(text).length > maxBytes) {
    throw new ApiError(413, "too_large", "That's more than we can take in one go.");
  }
  try {
    const parsed = JSON.parse(text);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error("not an object");
    return parsed as Record<string, unknown>;
  } catch {
    throw new ApiError(400, "bad_json", "The request wasn't valid JSON.");
  }
}

export function requireMethod(req: Request, ...methods: string[]) {
  if (!methods.includes(req.method)) {
    throw new ApiError(405, "method_not_allowed", `Use ${methods.join(" or ")}.`);
  }
}

/** Blocks cross-site writes: browsers always send Origin on POST/PATCH/DELETE. */
export function assertSameOrigin(req: Request) {
  const origin = req.headers.get("origin");
  if (!origin) return; // non-browser clients (curl, tests)
  const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host") ?? new URL(req.url).host;
  try {
    if (new URL(origin).host !== host) throw new Error("mismatch");
  } catch {
    throw new ApiError(403, "bad_origin", "Requests must come from the Handover site.");
  }
}
