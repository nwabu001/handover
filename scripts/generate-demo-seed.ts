/**
 * Writes the SQL migration that seeds the sample handover from shared/demo.ts.
 * Run with: node scripts/generate-demo-seed.ts
 * Only regenerate before the migration is first deployed; after that, add a
 * new migration instead of editing an applied one.
 */
import { writeFileSync } from "node:fs";
import { buildDemoSeedSql } from "../shared/demo-seed.ts";

const target = new URL("../netlify/database/migrations/20261211000200_seed_demo.sql", import.meta.url);
writeFileSync(target, buildDemoSeedSql());
console.log("Wrote", target.pathname);
