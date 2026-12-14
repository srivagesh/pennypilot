import { query } from '../config/db';
import { PaymentMethod, TransactionType } from '../types/domain';
import { getMonthRange, getPreviousMonth } from '../utils/date';
import { calculateRatePercent } from '../utils/money';
import { formatRecurringResponse, RecurringJoinRow } from './recurring.service';
import { formatTransactionRow, TransactionJoinRow } from './transaction.service';

const MONTH_NAMES = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec'
];

export async function getDashboardSummary(
  userId: string,
  month?: number,
  year?: number
) {
  const now = new Date();
  const targetMonth = month ?? now.getUTCMonth() + 1;
  const targetYear = year ?? now.getUTCFullYear();

  const { start, end } = getMonthRange(targetYear, targetMonth);
  const sixMonthStartDate = new Date(
    Date.UTC(targetYear, targetMonth - 6, 1, 0, 0, 0, 0)
  );

  const [
    allTimeRes,
    monthlyRes,
    categoryRes,
    sixMonthTxRes,
    recentRes,
    upcomingRes,
    unreadRes
  ] = await Promise.all([
    query<{ type: TransactionType; total_paise: string }>(
      `SELECT type, COALESCE(SUM(amount_paise), 0)::text AS total_paise
       FROM pennypilot.transactions WHERE user_id = $1 GROUP BY type`,
      [userId]
    ),
    query<{ type: TransactionType; total_paise: string }>(
      `SELECT type, COALESCE(SUM(amount_paise), 0)::text AS total_paise
       FROM pennypilot.transactions
       WHERE user_id = $1 AND date >= $2 AND date <= $3
       GROUP BY type`,
      [userId, start, end]
    ),
    query<{
      category_id: string;
      category_name: string;
      category_color: string;
      total_paise: string;
      count: string;
    }>(
      `SELECT t.category_id, c.name AS category_name, c.color AS category_color,
              COALESCE(SUM(t.amount_paise), 0)::text AS total_paise,
              COUNT(*)::text AS count
       FROM pennypilot.transactions t
       JOIN pennypilot.categories c ON c.id = t.category_id
       WHERE t.user_id = $1 AND t.type = 'expense' AND t.date >= $2 AND t.date <= $3
       GROUP BY t.category_id, c.name, c.color
       ORDER BY SUM(t.amount_paise) DESC`,
      [userId, start, end]
    ),
    query<{ type: TransactionType; amount_paise: string | number; date: Date }>(
      `SELECT type, amount_paise, date
       FROM pennypilot.transactions
       WHERE user_id = $1 AND date >= $2 AND date <= $3`,
      [userId, sixMonthStartDate, end]
    ),
    query<TransactionJoinRow>(
      `SELECT t.*, c.name AS cat_name, c.type AS cat_type, c.icon AS cat_icon, c.color AS cat_color
       FROM pennypilot.transactions t
       JOIN pennypilot.categories c ON c.id = t.category_id
       WHERE t.user_id = $1
       ORDER BY t.date DESC, t.created_at DESC
       LIMIT 6`,
      [userId]
    ),
    query<RecurringJoinRow>(
      `SELECT r.*, c.name AS cat_name, c.type AS cat_type, c.icon AS cat_icon, c.color AS cat_color
       FROM pennypilot.recurring_payments r
       JOIN pennypilot.categories c ON c.id = r.category_id
       WHERE r.user_id = $1 AND r.is_active = true
       ORDER BY r.next_due_date ASC
       LIMIT 5`,
      [userId]
    ),
    query<{ count: string }>(
      `SELECT COUNT(*)::text AS count FROM pennypilot.notifications
       WHERE user_id = $1 AND is_read = false`,
      [userId]
    )
  ]);

  const allTimeIncome = Number(
    allTimeRes.rows.find((r) => r.type === 'income')?.total_paise || '0'
  );
  const allTimeExpense = Number(
    allTimeRes.rows.find((r) => r.type === 'expense')?.total_paise || '0'
  );
  const totalBalancePaise = allTimeIncome - allTimeExpense;

  const monthlyIncomePaise = Number(
    monthlyRes.rows.find((r) => r.type === 'income')?.total_paise || '0'
  );
  const monthlyExpensePaise = Number(
    monthlyRes.rows.find((r) => r.type === 'expense')?.total_paise || '0'
  );
  const monthlySavingsPaise = monthlyIncomePaise - monthlyExpensePaise;
  const savingsRatePercent =
    monthlyIncomePaise > 0
      ? calculateRatePercent(monthlySavingsPaise, monthlyIncomePaise)
      : 0;

  const monthBuckets = new Map<string, { income: number; expense: number }>();
  for (const tx of sixMonthTxRes.rows) {
    const d = new Date(tx.date);
    const key = `${d.getUTCFullYear()}-${d.getUTCMonth() + 1}`;
    const entry = monthBuckets.get(key) ?? { income: 0, expense: 0 };
    if (tx.type === 'income') entry.income += Number(tx.amount_paise);
    else entry.expense += Number(tx.amount_paise);
    monthBuckets.set(key, entry);
  }

  const monthlyCashflow = [];
  for (let offset = 5; offset >= 0; offset -= 1) {
    const d = new Date(Date.UTC(targetYear, targetMonth - 1 - offset, 1));
    const y = d.getUTCFullYear();
    const m = d.getUTCMonth() + 1;
    const vals = monthBuckets.get(`${y}-${m}`) ?? { income: 0, expense: 0 };
    monthlyCashflow.push({
      year: y,
      month: m,
      label: `${MONTH_NAMES[m - 1]} ${String(y).slice(-2)}`,
      incomePaise: vals.income,
      expensePaise: vals.expense,
      savingsPaise: vals.income - vals.expense
    });
  }

  const spendingByCategory = categoryRes.rows.map((item) => {
    const totalPaise = Number(item.total_paise);
    return {
      categoryId: item.category_id,
      categoryName: item.category_name,
      categoryColor: item.category_color,
      totalPaise,
      count: Number(item.count),
      sharePercent: calculateRatePercent(totalPaise, monthlyExpensePaise)
    };
  });

  return {
    period: { month: targetMonth, year: targetYear },
    summary: {
      totalBalancePaise,
      monthlyIncomePaise,
      monthlyExpensePaise,
      monthlySavingsPaise,
      savingsRatePercent
    },
    monthlyCashflow,
    spendingByCategory,
    recentTransactions: recentRes.rows.map(formatTransactionRow),
    upcomingRecurring: upcomingRes.rows.map(formatRecurringResponse),
    unreadNotificationsCount: Number(unreadRes.rows[0]?.count || '0')
  };
}

export async function getAnalyticsReports(
  userId: string,
  period: 'weekly' | 'monthly' | 'yearly',
  month?: number,
  year?: number
) {
  const now = new Date();
  const targetMonth = month ?? now.getUTCMonth() + 1;
  const targetYear = year ?? now.getUTCFullYear();
  const currentRange = getMonthRange(targetYear, targetMonth);
  const prev = getPreviousMonth(targetYear, targetMonth);
  const prevRange = getMonthRange(prev.year, prev.month);

  let rangeStart: Date;
  let rangeEnd: Date;

  if (period === 'weekly') {
    rangeEnd = new Date(
      Date.UTC(
        now.getUTCFullYear(),
        now.getUTCMonth(),
        now.getUTCDate(),
        23,
        59,
        59,
        999
      )
    );
    rangeStart = new Date(rangeEnd.getTime() - 11 * 7 * 24 * 60 * 60 * 1000);
    rangeStart.setUTCHours(0, 0, 0, 0);
  } else if (period === 'yearly') {
    rangeEnd = new Date(Date.UTC(targetYear, 11, 31, 23, 59, 59, 999));
    rangeStart = new Date(Date.UTC(targetYear - 4, 0, 1, 0, 0, 0, 0));
  } else {
    rangeEnd = currentRange.end;
    rangeStart = new Date(Date.UTC(targetYear, targetMonth - 12, 1, 0, 0, 0, 0));
  }

  const [periodTxRes, categoryRes, currentMonthRes, prevMonthRes, paymentMethodRes] =
    await Promise.all([
      query<{ type: TransactionType; amount_paise: string | number; date: Date }>(
        `SELECT type, amount_paise, date
         FROM pennypilot.transactions
         WHERE user_id = $1 AND date >= $2 AND date <= $3`,
        [userId, rangeStart, rangeEnd]
      ),
      query<{
        category_id: string;
        category_name: string;
        category_color: string;
        total_paise: string;
        count: string;
      }>(
        `SELECT t.category_id, c.name AS category_name, c.color AS category_color,
                COALESCE(SUM(t.amount_paise), 0)::text AS total_paise,
                COUNT(*)::text AS count
         FROM pennypilot.transactions t
         JOIN pennypilot.categories c ON c.id = t.category_id
         WHERE t.user_id = $1 AND t.type = 'expense' AND t.date >= $2 AND t.date <= $3
         GROUP BY t.category_id, c.name, c.color
         ORDER BY SUM(t.amount_paise) DESC`,
        [userId, rangeStart, rangeEnd]
      ),
      query<{ type: TransactionType; total_paise: string }>(
        `SELECT type, COALESCE(SUM(amount_paise), 0)::text AS total_paise
         FROM pennypilot.transactions
         WHERE user_id = $1 AND date >= $2 AND date <= $3
         GROUP BY type`,
        [userId, currentRange.start, currentRange.end]
      ),
      query<{ type: TransactionType; total_paise: string }>(
        `SELECT type, COALESCE(SUM(amount_paise), 0)::text AS total_paise
         FROM pennypilot.transactions
         WHERE user_id = $1 AND date >= $2 AND date <= $3
         GROUP BY type`,
        [userId, prevRange.start, prevRange.end]
      ),
      query<{ payment_method: PaymentMethod; total_paise: string; count: string }>(
        `SELECT payment_method, COALESCE(SUM(amount_paise), 0)::text AS total_paise,
                COUNT(*)::text AS count
         FROM pennypilot.transactions
         WHERE user_id = $1 AND type = 'expense' AND date >= $2 AND date <= $3
         GROUP BY payment_method
         ORDER BY SUM(amount_paise) DESC`,
        [userId, rangeStart, rangeEnd]
      )
    ]);

  const trends: Array<{
    label: string;
    incomePaise: number;
    expensePaise: number;
    savingsPaise: number;
  }> = [];

  if (period === 'weekly') {
    const bucketMap = new Map<string, { income: number; expense: number }>();
    for (const tx of periodTxRes.rows) {
      const { isoYear, isoWeek } = getIsoWeekInfo(new Date(tx.date));
      const key = `${isoYear}-W${String(isoWeek).padStart(2, '0')}`;
      const entry = bucketMap.get(key) ?? { income: 0, expense: 0 };
      if (tx.type === 'income') entry.income += Number(tx.amount_paise);
      else entry.expense += Number(tx.amount_paise);
      bucketMap.set(key, entry);
    }

    for (let i = 11; i >= 0; i -= 1) {
      const d = new Date(rangeEnd.getTime() - i * 7 * 24 * 60 * 60 * 1000);
      const { isoYear, isoWeek } = getIsoWeekInfo(d);
      const key = `${isoYear}-W${String(isoWeek).padStart(2, '0')}`;
      const vals = bucketMap.get(key) ?? { income: 0, expense: 0 };
      trends.push({
        label: `W${isoWeek} '${String(isoYear).slice(-2)}`,
        incomePaise: vals.income,
        expensePaise: vals.expense,
        savingsPaise: vals.income - vals.expense
      });
    }
  } else if (period === 'yearly') {
    const bucketMap = new Map<number, { income: number; expense: number }>();
    for (const tx of periodTxRes.rows) {
      const y = new Date(tx.date).getUTCFullYear();
      const entry = bucketMap.get(y) ?? { income: 0, expense: 0 };
      if (tx.type === 'income') entry.income += Number(tx.amount_paise);
      else entry.expense += Number(tx.amount_paise);
      bucketMap.set(y, entry);
    }

    for (let y = targetYear - 4; y <= targetYear; y += 1) {
      const vals = bucketMap.get(y) ?? { income: 0, expense: 0 };
      trends.push({
        label: String(y),
        incomePaise: vals.income,
        expensePaise: vals.expense,
        savingsPaise: vals.income - vals.expense
      });
    }
  } else {
    const bucketMap = new Map<string, { income: number; expense: number }>();
    for (const tx of periodTxRes.rows) {
      const d = new Date(tx.date);
      const key = `${d.getUTCFullYear()}-${d.getUTCMonth() + 1}`;
      const entry = bucketMap.get(key) ?? { income: 0, expense: 0 };
      if (tx.type === 'income') entry.income += Number(tx.amount_paise);
      else entry.expense += Number(tx.amount_paise);
      bucketMap.set(key, entry);
    }

    for (let offset = 11; offset >= 0; offset -= 1) {
      const d = new Date(Date.UTC(targetYear, targetMonth - 1 - offset, 1));
      const y = d.getUTCFullYear();
      const m = d.getUTCMonth() + 1;
      const vals = bucketMap.get(`${y}-${m}`) ?? { income: 0, expense: 0 };
      trends.push({
        label: `${MONTH_NAMES[m - 1]} ${String(y).slice(-2)}`,
        incomePaise: vals.income,
        expensePaise: vals.expense,
        savingsPaise: vals.income - vals.expense
      });
    }
  }

  const totalPeriodExpensePaise = categoryRes.rows.reduce(
    (acc, c) => acc + Number(c.total_paise),
    0
  );
  const categoryAnalysis = categoryRes.rows.map((c) => {
    const totalPaise = Number(c.total_paise);
    return {
      categoryId: c.category_id,
      categoryName: c.category_name,
      categoryColor: c.category_color,
      totalPaise,
      count: Number(c.count),
      sharePercent: calculateRatePercent(totalPaise, totalPeriodExpensePaise)
    };
  });

  const currentIncome = Number(
    currentMonthRes.rows.find((t) => t.type === 'income')?.total_paise || '0'
  );
  const currentExpense = Number(
    currentMonthRes.rows.find((t) => t.type === 'expense')?.total_paise || '0'
  );
  const currentSavings = currentIncome - currentExpense;

  const prevIncome = Number(
    prevMonthRes.rows.find((t) => t.type === 'income')?.total_paise || '0'
  );
  const prevExpense = Number(
    prevMonthRes.rows.find((t) => t.type === 'expense')?.total_paise || '0'
  );
  const prevSavings = prevIncome - prevExpense;

  return {
    period,
    trends,
    categoryAnalysis,
    highestSpendingCategories: categoryAnalysis.slice(0, 5),
    paymentMethodBreakdown: paymentMethodRes.rows.map((p) => {
      const totalPaise = Number(p.total_paise);
      return {
        paymentMethod: p.payment_method,
        totalPaise,
        count: Number(p.count),
        sharePercent: calculateRatePercent(totalPaise, totalPeriodExpensePaise)
      };
    }),
    monthOverMonth: {
      currentLabel: `${MONTH_NAMES[targetMonth - 1]} ${targetYear}`,
      previousLabel: `${MONTH_NAMES[prev.month - 1]} ${prev.year}`,
      income: {
        currentPaise: currentIncome,
        previousPaise: prevIncome,
        deltaPaise: currentIncome - prevIncome,
        deltaPercent:
          prevIncome > 0
            ? calculateRatePercent(currentIncome - prevIncome, prevIncome)
            : 0
      },
      expense: {
        currentPaise: currentExpense,
        previousPaise: prevExpense,
        deltaPaise: currentExpense - prevExpense,
        deltaPercent:
          prevExpense > 0
            ? calculateRatePercent(currentExpense - prevExpense, prevExpense)
            : 0
      },
      savings: {
        currentPaise: currentSavings,
        previousPaise: prevSavings,
        deltaPaise: currentSavings - prevSavings
      }
    }
  };
}

function getIsoWeekInfo(date: Date): { isoYear: number; isoWeek: number } {
  const target = new Date(
    Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate())
  );
  const dayNum = target.getUTCDay() || 7;
  target.setUTCDate(target.getUTCDate() + 4 - dayNum);
  const isoYear = target.getUTCFullYear();
  const yearStart = new Date(Date.UTC(isoYear, 0, 1));
  const isoWeek = Math.ceil(
    ((target.getTime() - yearStart.getTime()) / 86400000 + 1) / 7
  );
  return { isoYear, isoWeek };
}
