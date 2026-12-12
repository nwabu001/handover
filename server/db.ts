import { getDatabase, type DatabaseConnection } from "@netlify/database";

let cached: DatabaseConnection | undefined;

/** One client per function instance; Netlify reuses warm instances. */
export function db(): DatabaseConnection {
  if (!cached) cached = getDatabase();
  return cached;
}

/** Test hook: point the app at a specific database. */
export function setDatabaseForTests(connection: DatabaseConnection | undefined) {
  cached = connection;
}
