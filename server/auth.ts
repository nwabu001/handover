import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { ApiError } from "./http.ts";

const SLUG_ALPHABET = "abcdefghjkmnpqrstuvwxyz23456789"; // no 0/o/1/l/i

export function newSlug(length = 10): string {
  const bytes = randomBytes(length);
  let out = "";
  for (const b of bytes) out += SLUG_ALPHABET[b % SLUG_ALPHABET.length];
  return out;
}

export function newEditKey(): string {
  return randomBytes(24).toString("base64url");
}

export function hashKey(key: string): string {
  return createHash("sha256").update(`handover-edit:${key}`).digest("hex");
}

export function keyMatches(key: string | null | undefined, storedHash: string): boolean {
  if (!key || key.length > 200 || !/^[0-9a-f]{64}$/.test(storedHash)) return false;
  const a = Buffer.from(hashKey(key), "hex");
  const b = Buffer.from(storedHash, "hex");
  return a.length === b.length && timingSafeEqual(a, b);
}

export function editKeyFrom(req: Request): string | null {
  return req.headers.get("x-edit-key");
}

export function assertOwner(req: Request, storedHash: string) {
  if (!keyMatches(editKeyFrom(req), storedHash)) {
    throw new ApiError(403, "not_owner", "This private link isn't valid for this handover.");
  }
}

/** Salted, truncated hash so rate limits never store a raw IP address. */
export function subjectFor(ip: string | undefined, scope: string): string {
  const salt = process.env.HANDOVER_HASH_SALT ?? process.env.SITE_ID ?? "handover-local";
  return createHash("sha256").update(`${salt}:${scope}:${ip ?? "unknown"}`).digest("hex").slice(0, 32);
}

export function validSlug(slug: string | undefined): string {
  if (!slug || !/^[a-z0-9-]{3,40}$/.test(slug)) throw new ApiError(404, "not_found", "We couldn't find that handover.");
  return slug;
}
