import { db } from "./db.ts";
import { ApiError } from "./http.ts";

export interface LimitRule {
  bucket: string;
  limit: number;
  windowSeconds: number;
  message: string;
}

export const RULES = {
  structurePerIp: { bucket: "structure:ip", limit: 12, windowSeconds: 3600, message: "You've built a lot of handovers this hour. Try again a bit later." },
  createPerIp: { bucket: "create:ip", limit: 10, windowSeconds: 3600, message: "You've created several handovers this hour. Try again a bit later." },
  askPerIp: { bucket: "ask:ip", limit: 25, windowSeconds: 600, message: "That's a lot of questions in a few minutes. Wait a little and ask again." },
  askPerHandover: { bucket: "ask:handover", limit: 300, windowSeconds: 86400, message: "This handover has answered its daily limit of questions. Please contact the people listed on the page." },
  catchupPerHandover: { bucket: "catchup:handover", limit: 12, windowSeconds: 86400, message: "You've refreshed the catch-up summary a lot today. Try again tomorrow." },
} satisfies Record<string, LimitRule>;

/**
 * Records one event and throws 429 if the subject already used its quota in
 * the window. Count and insert run as a single statement.
 */
export async function consume(rule: LimitRule, subject: string): Promise<void> {
  const rows = await db().sql<{ n: number; allowed: boolean }>`
    WITH recent AS (
      SELECT count(*)::int AS n FROM rate_events
      WHERE bucket = ${rule.bucket} AND subject = ${subject}
        AND created_at > now() - (${rule.windowSeconds}::int * interval '1 second')
    ), ins AS (
      INSERT INTO rate_events (bucket, subject)
      SELECT ${rule.bucket}, ${subject} WHERE (SELECT n FROM recent) < ${rule.limit}
      RETURNING 1
    )
    SELECT (SELECT n FROM recent) AS n, EXISTS (SELECT 1 FROM ins) AS allowed`;
  if (!rows[0]?.allowed) throw new ApiError(429, "rate_limited", rule.message);
}
