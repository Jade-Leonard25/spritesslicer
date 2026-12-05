
import { drizzle } from 'drizzle-orm/node-postgres';
import pg from 'pg';

import * as schema from '../schema';

const { Pool } = pg;

const pool = new Pool({
  connectionString: import.meta.env.DATABASE_URL,
  max: 5,
});

export const db = drizzle(pool, { schema });

export { pool };
