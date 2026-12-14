import { newDb } from 'pg-mem';
import { Pool } from 'pg';
import { ensureSchema, query, setTestPool } from '../config/db';

beforeAll(async () => {
  process.env.NODE_ENV = 'test';
  process.env.JWT_SECRET = 'test_jwt_secret_key_for_pennypilot_suites';

  const mem = newDb({ autoCreateForeignKeyIndices: true });
  const pgAdapter = mem.adapters.createPg();
  const testPool = new pgAdapter.Pool() as unknown as Pool;
  setTestPool(testPool);
  await ensureSchema();
});

afterEach(async () => {
  await query(`DELETE FROM pennypilot.notifications`);
  await query(`DELETE FROM pennypilot.goal_contributions`);
  await query(`DELETE FROM pennypilot.financial_goals`);
  await query(`DELETE FROM pennypilot.budgets`);
  await query(`DELETE FROM pennypilot.transactions`);
  await query(`DELETE FROM pennypilot.recurring_payments`);
  await query(`DELETE FROM pennypilot.categories`);
  await query(`DELETE FROM pennypilot.users`);
});

afterAll(async () => {
  setTestPool(null);
});
