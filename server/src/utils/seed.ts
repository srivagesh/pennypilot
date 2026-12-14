import bcrypt from 'bcryptjs';
import crypto from 'crypto';
import { disconnectDatabase, ensureSchema, query } from '../config/db';
import { evaluateBudgetAlertsForCategory } from '../services/budget.service';
import { seedDefaultCategoriesForUser } from '../services/category.service';
import { buildTransactionFingerprint } from '../services/transaction.service';
import { PaymentMethod, TransactionType } from '../types/domain';
import { rupeesToPaise } from './money';

export async function seedDemoData(
  options: { resetExisting?: boolean } = { resetExisting: true }
): Promise<void> {
  const demoEmail = 'demo@pennypilot.in';
  const existing = await query<{ id: string }>(
    `SELECT id FROM pennypilot.users WHERE email = $1`,
    [demoEmail]
  );

  if (existing.rows[0]) {
    if (!options.resetExisting) return;
    await query(`DELETE FROM pennypilot.users WHERE id = $1`, [existing.rows[0].id]);
  }

  const userId = crypto.randomUUID();
  const passwordHash = await bcrypt.hash('DemoPass@123', 12);

  await query(
    `INSERT INTO pennypilot.users (id, name, email, password_hash, currency, monthly_income_target_paise, theme_preference)
     VALUES ($1, 'Aarav Sharma', $2, $3, 'INR', $4, 'light')`,
    [userId, demoEmail, passwordHash, rupeesToPaise(95000)]
  );

  const categories = await seedDefaultCategoriesForUser(userId);
  const catMap = new Map<string, string>(
    categories.map((c) => [`${c.type}:${c.name}`, c.id])
  );

  const now = new Date();
  const curYear = now.getUTCFullYear();
  const curMonth = now.getUTCMonth() + 1;
  const curDay = now.getUTCDate();

  const makeDate = (monthOffset: number, day: number) => {
    const d = new Date(Date.UTC(curYear, curMonth - 1 + monthOffset, 1, 10, 0, 0));
    const maxDay = new Date(
      Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)
    ).getUTCDate();
    d.setUTCDate(Math.min(day, maxDay));
    return d;
  };

  const txSeeds: Array<{
    monthOffset: number;
    day: number;
    type: TransactionType;
    category: string;
    title: string;
    description: string;
    amount: number;
    paymentMethod: PaymentMethod;
    isRecurring?: boolean;
  }> = [];

  for (const offset of [-3, -2, -1, 0]) {
    const isCurrent = offset === 0;
    txSeeds.push(
      {
        monthOffset: offset,
        day: 1,
        type: 'income',
        category: 'Salary',
        title: 'Monthly Tech Salary',
        description: 'Direct bank deposit',
        amount: 85000,
        paymentMethod: 'bank_transfer',
        isRecurring: true
      },
      {
        monthOffset: offset,
        day: 2,
        type: 'expense',
        category: 'Rent',
        title: 'Apartment Monthly Rent',
        description: '2BHK HSR Layout',
        amount: 22000,
        paymentMethod: 'bank_transfer',
        isRecurring: true
      },
      {
        monthOffset: offset,
        day: 4,
        type: 'expense',
        category: 'Utilities',
        title: 'Fiber Broadband & Electricity',
        description: 'ACT Fibernet + BESCOM',
        amount: 3150,
        paymentMethod: 'upi',
        isRecurring: true
      }
    );

    if (!isCurrent || curDay >= 6) {
      txSeeds.push({
        monthOffset: offset,
        day: 6,
        type: 'expense',
        category: 'Food',
        title: 'Weekly Groceries & Fresh Produce',
        description: 'BigBasket & local market',
        amount: 4250 + Math.abs(offset) * 320,
        paymentMethod: 'upi'
      });
    }

    if (!isCurrent || curDay >= 9) {
      txSeeds.push({
        monthOffset: offset,
        day: 9,
        type: 'expense',
        category: 'Transport',
        title: 'Metro Pass & Cab Commute',
        description: 'Namma Metro + Uber',
        amount: 2450 + Math.abs(offset) * 180,
        paymentMethod: 'upi'
      });
    }

    if (!isCurrent || curDay >= 12) {
      txSeeds.push({
        monthOffset: offset,
        day: 12,
        type: 'income',
        category: 'Freelance',
        title: 'UI Architecture Consulting',
        description: 'Milestone payout',
        amount: offset === -1 ? 18500 : 12000,
        paymentMethod: 'bank_transfer'
      });
    }

    if (!isCurrent || curDay >= 14) {
      txSeeds.push(
        {
          monthOffset: offset,
          day: 14,
          type: 'expense',
          category: 'Food',
          title: 'Team Lunch & Weekend Dining',
          description: 'Restaurants and coffee',
          amount: 3890,
          paymentMethod: 'card'
        },
        {
          monthOffset: offset,
          day: 14,
          type: 'expense',
          category: 'Entertainment',
          title: 'Streaming & Movie Night',
          description: 'OTT subscriptions & IMAX tickets',
          amount: 1650,
          paymentMethod: 'card'
        }
      );
    }

    if (!isCurrent) {
      txSeeds.push(
        {
          monthOffset: offset,
          day: 18,
          type: 'expense',
          category: 'Shopping',
          title: 'Apparel & Home Essentials',
          description: 'Myntra & Amazon',
          amount: 5400,
          paymentMethod: 'card'
        },
        {
          monthOffset: offset,
          day: 22,
          type: 'expense',
          category: 'Healthcare',
          title: 'Pharmacy & Preventive Checkup',
          description: 'Apollo Pharmacy',
          amount: 1950,
          paymentMethod: 'upi'
        },
        {
          monthOffset: offset,
          day: 25,
          type: 'expense',
          category: 'Education',
          title: 'Technical Books & Cloud Lab',
          description: 'O’Reilly + AWS lab credits',
          amount: 2100,
          paymentMethod: 'card'
        }
      );
    }
  }

  for (const item of txSeeds) {
    const date = makeDate(item.monthOffset, item.day);
    const amountPaise = rupeesToPaise(item.amount);
    const categoryId = catMap.get(`${item.type}:${item.category}`)!;
    await query(
      `INSERT INTO pennypilot.transactions
         (id, user_id, type, amount_paise, category_id, title, description, payment_method, date, is_recurring, dedup_fingerprint)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)`,
      [
        crypto.randomUUID(),
        userId,
        item.type,
        amountPaise,
        categoryId,
        item.title,
        item.description,
        item.paymentMethod,
        date,
        Boolean(item.isRecurring),
        buildTransactionFingerprint({
          userId,
          date,
          type: item.type,
          amountPaise,
          title: item.title
        })
      ]
    );
  }

  const budgetSeeds = [
    { category: 'Food', limit: 9500, threshold: 80 },
    { category: 'Transport', limit: 4000, threshold: 80 },
    { category: 'Shopping', limit: 6000, threshold: 80 },
    { category: 'Entertainment', limit: 2500, threshold: 75 },
    { category: 'Utilities', limit: 3500, threshold: 85 }
  ];

  for (const b of budgetSeeds) {
    const categoryId = catMap.get(`expense:${b.category}`)!;
    await query(
      `INSERT INTO pennypilot.budgets
         (id, user_id, category_id, month, year, limit_paise, alert_threshold_percent)
       VALUES ($1, $2, $3, $4, $5, $6, $7)`,
      [
        crypto.randomUUID(),
        userId,
        categoryId,
        curMonth,
        curYear,
        rupeesToPaise(b.limit),
        b.threshold
      ]
    );
    await evaluateBudgetAlertsForCategory(userId, categoryId, curYear, curMonth);
  }

  const goalSeeds = [
    {
      title: '6-Month Emergency Fund',
      category: 'emergency_fund',
      target: 300000,
      saved: 185000,
      targetDate: makeDate(6, 1),
      contribs: [
        { amount: 150000, note: 'Existing FD reserve', date: makeDate(-2, 5) },
        { amount: 35000, note: 'Monthly transfer', date: makeDate(-1, 5) }
      ]
    },
    {
      title: 'Workstation Laptop Upgrade',
      category: 'laptop',
      target: 145000,
      saved: 92000,
      targetDate: makeDate(3, 15),
      contribs: [
        { amount: 92000, note: 'Freelance savings allocation', date: makeDate(-1, 15) }
      ]
    },
    {
      title: 'Ladakh Bike & Road Trip',
      category: 'travel',
      target: 65000,
      saved: 41000,
      targetDate: makeDate(4, 10),
      contribs: [{ amount: 41000, note: 'Travel jar', date: makeDate(-1, 20) }]
    }
  ];

  for (const g of goalSeeds) {
    const goalId = crypto.randomUUID();
    await query(
      `INSERT INTO pennypilot.financial_goals
         (id, user_id, title, category, target_amount_paise, saved_amount_paise, target_date, status)
       VALUES ($1, $2, $3, $4, $5, $6, $7, 'active')`,
      [
        goalId,
        userId,
        g.title,
        g.category,
        rupeesToPaise(g.target),
        rupeesToPaise(g.saved),
        g.targetDate
      ]
    );
    for (const c of g.contribs) {
      await query(
        `INSERT INTO pennypilot.goal_contributions (id, goal_id, user_id, amount_paise, note, date)
         VALUES ($1, $2, $3, $4, $5, $6)`,
        [crypto.randomUUID(), goalId, userId, rupeesToPaise(c.amount), c.note, c.date]
      );
    }
  }

  const nextMonthDate = (day: number) => {
    const candidate = makeDate(0, day);
    if (candidate.getTime() < now.getTime()) return makeDate(1, day);
    return candidate;
  };

  const recurringSeeds = [
    {
      title: 'Apartment Monthly Rent',
      kind: 'rent',
      type: 'expense',
      amount: 22000,
      category: 'Rent',
      method: 'bank_transfer',
      freq: 'monthly',
      start: makeDate(-3, 2),
      nextDue: nextMonthDate(2),
      lastPaid: makeDate(0, 2),
      remind: 5
    },
    {
      title: 'Home Broadband & Cloud Storage',
      kind: 'subscription',
      type: 'expense',
      amount: 1499,
      category: 'Utilities',
      method: 'upi',
      freq: 'monthly',
      start: makeDate(-3, 20),
      nextDue: makeDate(0, Math.min(28, curDay + 2)),
      lastPaid: makeDate(-1, 20),
      remind: 5
    },
    {
      title: 'Health & Term Insurance EMI',
      kind: 'emi',
      type: 'expense',
      amount: 4500,
      category: 'Healthcare',
      method: 'bank_transfer',
      freq: 'monthly',
      start: makeDate(-3, 24),
      nextDue: makeDate(0, Math.min(28, curDay + 4)),
      lastPaid: makeDate(-1, 24),
      remind: 5
    },
    {
      title: 'Monthly Tech Salary',
      kind: 'income',
      type: 'income',
      amount: 85000,
      category: 'Salary',
      method: 'bank_transfer',
      freq: 'monthly',
      start: makeDate(-3, 1),
      nextDue: makeDate(1, 1),
      lastPaid: makeDate(0, 1),
      remind: 3
    }
  ];

  for (const r of recurringSeeds) {
    await query(
      `INSERT INTO pennypilot.recurring_payments
         (id, user_id, title, kind, type, amount_paise, category_id, payment_method, frequency, start_date, next_due_date, last_paid_date, reminder_days_before, is_active)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, true)`,
      [
        crypto.randomUUID(),
        userId,
        r.title,
        r.kind,
        r.type,
        rupeesToPaise(r.amount),
        catMap.get(`${r.type}:${r.category}`)!,
        r.method,
        r.freq,
        r.start,
        r.nextDue,
        r.lastPaid,
        r.remind
      ]
    );
  }
}

if (require.main === module) {
  ensureSchema()
    .then(() => seedDemoData({ resetExisting: true }))
    .then(async () => {
      console.log('Seeded PennyPilot demo account (demo@pennypilot.in / DemoPass@123)');
      await disconnectDatabase();
      process.exit(0);
    })
    .catch(async (err) => {
      console.error('Seed failed:', err);
      await disconnectDatabase();
      process.exit(1);
    });
}
