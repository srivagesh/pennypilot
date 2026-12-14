import { Pool, PoolClient, QueryResult, QueryResultRow } from 'pg';
import { ApiError } from '../utils/ApiError';
import { env } from './env';

let pool: Pool | null = null;
let schemaPromise: Promise<void> | null = null;
let autoSeedHook: (() => Promise<void>) | null = null;

export function registerAutoSeedHook(fn: () => Promise<void>): void {
  autoSeedHook = fn;
}

export function setTestPool(testPool: Pool | null): void {
  pool = testPool;
  schemaPromise = null;
}

export function getPool(): Pool {
  if (pool) return pool;

  const connectionString =
    process.env.POSTGRES_URL ||
    process.env.POSTGRES_PRISMA_URL ||
    process.env.DATABASE_URL ||
    env.DATABASE_URL;

  if (!connectionString) {
    throw new ApiError(
      503,
      'Database connection is not configured. Connect Supabase (POSTGRES_URL) in environment settings.',
      'DB_NOT_CONFIGURED'
    );
  }

  const parsedUrl = new URL(connectionString);
  const isLocal =
    parsedUrl.hostname === '127.0.0.1' || parsedUrl.hostname === 'localhost';

  pool = new Pool({
    host: parsedUrl.hostname,
    port: parsedUrl.port ? Number(parsedUrl.port) : 5432,
    user: decodeURIComponent(parsedUrl.username),
    password: decodeURIComponent(parsedUrl.password),
    database: parsedUrl.pathname.replace(/^\//, '') || 'postgres',
    max: 5,
    idleTimeoutMillis: 20000,
    connectionTimeoutMillis: 10000,
    ...(isLocal ? {} : { ssl: { rejectUnauthorized: false } })
  });

  return pool;
}

export async function query<T extends QueryResultRow = QueryResultRow>(
  text: string,
  params?: unknown[]
): Promise<QueryResult<T>> {
  return getPool().query<T>(text, params);
}

export async function withTransaction<T>(
  fn: (client: PoolClient) => Promise<T>
): Promise<T> {
  const client = await getPool().connect();
  try {
    await client.query('BEGIN');
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

const SCHEMA_STATEMENTS: string[] = [
  `CREATE SCHEMA IF NOT EXISTS pennypilot`,
  `CREATE TABLE IF NOT EXISTS pennypilot.users (
    id UUID PRIMARY KEY,
    name TEXT NOT NULL,
    email TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    currency TEXT NOT NULL DEFAULT 'INR',
    monthly_income_target_paise BIGINT NOT NULL DEFAULT 0 CHECK (monthly_income_target_paise >= 0),
    theme_preference TEXT NOT NULL DEFAULT 'system' CHECK (theme_preference IN ('light', 'dark', 'system')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`,
  `CREATE TABLE IF NOT EXISTS pennypilot.categories (
    id UUID PRIMARY KEY,
    user_id UUID NOT NULL REFERENCES pennypilot.users(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    type TEXT NOT NULL CHECK (type IN ('income', 'expense')),
    icon TEXT NOT NULL DEFAULT 'tag',
    color TEXT NOT NULL DEFAULT '#10b981',
    is_default BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (user_id, name, type)
  )`,
  `CREATE INDEX IF NOT EXISTS categories_user_id_idx ON pennypilot.categories (user_id)`,
  `CREATE TABLE IF NOT EXISTS pennypilot.recurring_payments (
    id UUID PRIMARY KEY,
    user_id UUID NOT NULL REFERENCES pennypilot.users(id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    kind TEXT NOT NULL DEFAULT 'subscription' CHECK (kind IN ('rent', 'subscription', 'bill', 'emi', 'income', 'other')),
    type TEXT NOT NULL DEFAULT 'expense' CHECK (type IN ('income', 'expense')),
    amount_paise BIGINT NOT NULL CHECK (amount_paise > 0),
    category_id UUID NOT NULL REFERENCES pennypilot.categories(id) ON DELETE RESTRICT,
    payment_method TEXT NOT NULL CHECK (payment_method IN ('cash', 'upi', 'card', 'bank_transfer')),
    frequency TEXT NOT NULL CHECK (frequency IN ('weekly', 'monthly', 'quarterly', 'yearly')),
    start_date TIMESTAMPTZ NOT NULL,
    next_due_date TIMESTAMPTZ NOT NULL,
    last_paid_date TIMESTAMPTZ,
    reminder_days_before INTEGER NOT NULL DEFAULT 3 CHECK (reminder_days_before >= 0 AND reminder_days_before <= 30),
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    notes TEXT NOT NULL DEFAULT '',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`,
  `CREATE INDEX IF NOT EXISTS recurring_user_due_idx ON pennypilot.recurring_payments (user_id, is_active, next_due_date)`,
  `CREATE INDEX IF NOT EXISTS recurring_category_idx ON pennypilot.recurring_payments (category_id)`,
  `CREATE TABLE IF NOT EXISTS pennypilot.transactions (
    id UUID PRIMARY KEY,
    user_id UUID NOT NULL REFERENCES pennypilot.users(id) ON DELETE CASCADE,
    type TEXT NOT NULL CHECK (type IN ('income', 'expense')),
    amount_paise BIGINT NOT NULL CHECK (amount_paise > 0),
    category_id UUID NOT NULL REFERENCES pennypilot.categories(id) ON DELETE RESTRICT,
    title TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    payment_method TEXT NOT NULL CHECK (payment_method IN ('cash', 'upi', 'card', 'bank_transfer')),
    date TIMESTAMPTZ NOT NULL,
    is_recurring BOOLEAN NOT NULL DEFAULT FALSE,
    recurring_payment_id UUID REFERENCES pennypilot.recurring_payments(id) ON DELETE SET NULL,
    import_batch_id TEXT,
    dedup_fingerprint TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`,
  `CREATE INDEX IF NOT EXISTS transactions_user_date_idx ON pennypilot.transactions (user_id, date DESC)`,
  `CREATE INDEX IF NOT EXISTS transactions_user_type_date_idx ON pennypilot.transactions (user_id, type, date DESC)`,
  `CREATE INDEX IF NOT EXISTS transactions_user_cat_date_idx ON pennypilot.transactions (user_id, category_id, date DESC)`,
  `CREATE INDEX IF NOT EXISTS transactions_user_fp_idx ON pennypilot.transactions (user_id, dedup_fingerprint)`,
  `CREATE INDEX IF NOT EXISTS transactions_recurring_idx ON pennypilot.transactions (user_id, recurring_payment_id, date DESC)`,
  `CREATE TABLE IF NOT EXISTS pennypilot.budgets (
    id UUID PRIMARY KEY,
    user_id UUID NOT NULL REFERENCES pennypilot.users(id) ON DELETE CASCADE,
    category_id UUID NOT NULL REFERENCES pennypilot.categories(id) ON DELETE RESTRICT,
    month INTEGER NOT NULL CHECK (month >= 1 AND month <= 12),
    year INTEGER NOT NULL CHECK (year >= 2000 AND year <= 2100),
    limit_paise BIGINT NOT NULL CHECK (limit_paise > 0),
    alert_threshold_percent INTEGER NOT NULL DEFAULT 80 CHECK (alert_threshold_percent >= 1 AND alert_threshold_percent <= 100),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (user_id, category_id, month, year)
  )`,
  `CREATE INDEX IF NOT EXISTS budgets_user_period_idx ON pennypilot.budgets (user_id, year, month)`,
  `CREATE INDEX IF NOT EXISTS budgets_category_idx ON pennypilot.budgets (category_id)`,
  `CREATE TABLE IF NOT EXISTS pennypilot.financial_goals (
    id UUID PRIMARY KEY,
    user_id UUID NOT NULL REFERENCES pennypilot.users(id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    category TEXT NOT NULL DEFAULT 'personal_savings' CHECK (category IN ('emergency_fund', 'laptop', 'education', 'travel', 'personal_savings', 'other')),
    target_amount_paise BIGINT NOT NULL CHECK (target_amount_paise > 0),
    saved_amount_paise BIGINT NOT NULL DEFAULT 0 CHECK (saved_amount_paise >= 0),
    target_date TIMESTAMPTZ,
    status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'completed', 'paused')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`,
  `CREATE INDEX IF NOT EXISTS goals_user_status_idx ON pennypilot.financial_goals (user_id, status, created_at DESC)`,
  `CREATE TABLE IF NOT EXISTS pennypilot.goal_contributions (
    id UUID PRIMARY KEY,
    goal_id UUID NOT NULL REFERENCES pennypilot.financial_goals(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES pennypilot.users(id) ON DELETE CASCADE,
    amount_paise BIGINT NOT NULL CHECK (amount_paise > 0),
    note TEXT NOT NULL DEFAULT '',
    date TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`,
  `CREATE INDEX IF NOT EXISTS goal_contrib_goal_idx ON pennypilot.goal_contributions (goal_id, date DESC)`,
  `CREATE TABLE IF NOT EXISTS pennypilot.notifications (
    id UUID PRIMARY KEY,
    user_id UUID NOT NULL REFERENCES pennypilot.users(id) ON DELETE CASCADE,
    type TEXT NOT NULL CHECK (type IN ('budget_warning', 'budget_exceeded', 'recurring_due', 'cashflow_shortage', 'goal_milestone')),
    title TEXT NOT NULL,
    message TEXT NOT NULL,
    is_read BOOLEAN NOT NULL DEFAULT FALSE,
    related_entity_id UUID,
    dedup_key TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`,
  `CREATE INDEX IF NOT EXISTS notifications_user_read_idx ON pennypilot.notifications (user_id, is_read, created_at DESC)`,
  `CREATE INDEX IF NOT EXISTS notifications_user_dedup_idx ON pennypilot.notifications (user_id, dedup_key)`
];

const RLS_TABLES = [
  'users',
  'categories',
  'recurring_payments',
  'transactions',
  'budgets',
  'financial_goals',
  'goal_contributions',
  'notifications'
];

export async function ensureSchema(): Promise<void> {
  if (schemaPromise) return schemaPromise;

  schemaPromise = (async () => {
    const db = getPool();
    for (const stmt of SCHEMA_STATEMENTS) {
      await db.query(stmt);
    }

    if (env.NODE_ENV !== 'test') {
      for (const table of RLS_TABLES) {
        await db.query(`ALTER TABLE pennypilot.${table} ENABLE ROW LEVEL SECURITY`);
      }

      if (autoSeedHook) {
        const countRes = await db.query<{ count: string }>(
          `SELECT COUNT(*)::text AS count FROM pennypilot.users`
        );
        if (Number(countRes.rows[0]?.count || '0') === 0) {
          await autoSeedHook();
        }
      }
    }
  })().catch((err) => {
    schemaPromise = null;
    throw err;
  });

  return schemaPromise;
}

export async function getDatabaseHealth(): Promise<'connected' | 'disconnected'> {
  try {
    await getPool().query('SELECT 1');
    return 'connected';
  } catch (err) {
    console.error('Database health check failed:', err);
    return 'disconnected';
  }
}

export async function disconnectDatabase(): Promise<void> {
  schemaPromise = null;
  if (pool) {
    await pool.end();
    pool = null;
  }
}
