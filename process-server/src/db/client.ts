import { drizzle } from "drizzle-orm/d1";
import * as schema from "./schema";

export function getDatabase(database: D1Database) {
  return drizzle(database, { schema });
}

export type ProcessDatabase = ReturnType<typeof getDatabase>;
