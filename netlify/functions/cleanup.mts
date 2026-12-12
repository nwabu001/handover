import type { Config } from "@netlify/functions";
import { purgeExpired } from "../../server/repo.ts";

// Runs daily: deletes handovers 30 days after their return date, old rate-limit
// counters, and visitors' questions on the sample handover.
export default async () => {
  const result = await purgeExpired();
  console.log("[handover] cleanup", result);
};

export const config: Config = { schedule: "@daily" };
