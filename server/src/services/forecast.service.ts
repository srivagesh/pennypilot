import { query } from '../config/db';
import { RecurringKind, TransactionType } from '../types/domain';
import { getDaysInMonth, getMonthRange, startOfUtcDay } from '../utils/date';
import { formatINR } from '../utils/money';
import { createDeduplicatedNotification } from './notification.service';

export async function getCashflowForecast(
  userId: string,
  referenceDate: Date = new Date()
) {
  const year = referenceDate.getUTCFullYear();
  const month = referenceDate.getUTCMonth() + 1;
  const currentDay = referenceDate.getUTCDate();
  const daysInMonth = getDaysInMonth(year, month);
  const remainingDaysInMonth = Math.max(0, daysInMonth - currentDay);

  const currentMonthRange = getMonthRange(year, month);
  const todayStart = startOfUtcDay(referenceDate);

  const threeMonthsAgoStart = new Date(Date.UTC(year, month - 4, 1, 0, 0, 0, 0));
  const lastFullMonthEnd = new Date(Date.UTC(year, month - 1, 0, 23, 59, 59, 999));

  const [allTimeRes, currentMonthRes, trailingTxRes, recurringRes] = await Promise.all([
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
      [userId, currentMonthRange.start, currentMonthRange.end]
    ),
    query<{
      type: TransactionType;
      amount_paise: string | number;
      is_recurring: boolean;
      date: Date;
    }>(
      `SELECT type, amount_paise, is_recurring, date
       FROM pennypilot.transactions
       WHERE user_id = $1 AND date >= $2 AND date <= $3`,
      [userId, threeMonthsAgoStart, lastFullMonthEnd]
    ),
    query<{
      id: string;
      title: string;
      type: TransactionType;
      kind: RecurringKind;
      amount_paise: string | number;
      next_due_date: Date;
    }>(
      `SELECT id, title, type, kind, amount_paise, next_due_date
       FROM pennypilot.recurring_payments
       WHERE user_id = $1 AND is_active = true AND next_due_date <= $2
       ORDER BY next_due_date ASC`,
      [userId, currentMonthRange.end]
    )
  ]);

  const allTimeIncome = Number(
    allTimeRes.rows.find((t) => t.type === 'income')?.total_paise || '0'
  );
  const allTimeExpense = Number(
    allTimeRes.rows.find((t) => t.type === 'expense')?.total_paise || '0'
  );
  const currentBalancePaise = allTimeIncome - allTimeExpense;

  const monthIncomeToDatePaise = Number(
    currentMonthRes.rows.find((t) => t.type === 'income')?.total_paise || '0'
  );
  const monthExpenseToDatePaise = Number(
    currentMonthRes.rows.find((t) => t.type === 'expense')?.total_paise || '0'
  );

  const monthBuckets = new Map<
    string,
    { income: number; totalExpense: number; nonRecurringExpense: number }
  >();
  for (const row of trailingTxRes.rows) {
    const d = new Date(row.date);
    const key = `${d.getUTCFullYear()}-${d.getUTCMonth() + 1}`;
    const entry = monthBuckets.get(key) ?? {
      income: 0,
      totalExpense: 0,
      nonRecurringExpense: 0
    };
    const amt = Number(row.amount_paise);
    if (row.type === 'income') {
      entry.income += amt;
    } else {
      entry.totalExpense += amt;
      if (!row.is_recurring) {
        entry.nonRecurringExpense += amt;
      }
    }
    monthBuckets.set(key, entry);
  }

  const activeTrailingMonths = Math.max(1, monthBuckets.size);
  let trailingIncomeSum = 0;
  let trailingExpenseSum = 0;
  let trailingNonRecurringExpenseSum = 0;

  for (const b of monthBuckets.values()) {
    trailingIncomeSum += b.income;
    trailingExpenseSum += b.totalExpense;
    trailingNonRecurringExpenseSum += b.nonRecurringExpense;
  }

  const averageMonthlyIncomePaise =
    monthBuckets.size > 0
      ? Math.round(trailingIncomeSum / activeTrailingMonths)
      : monthIncomeToDatePaise;

  const averageMonthlyExpensePaise =
    monthBuckets.size > 0
      ? Math.round(trailingExpenseSum / activeTrailingMonths)
      : monthExpenseToDatePaise;

  const averageMonthlySavingsPaise =
    averageMonthlyIncomePaise - averageMonthlyExpensePaise;

  let dailyDiscretionaryExpensePaise = 0;
  if (monthBuckets.size > 0) {
    const avgMonthlyDiscretionary =
      trailingNonRecurringExpenseSum / activeTrailingMonths;
    dailyDiscretionaryExpensePaise = Math.round(avgMonthlyDiscretionary / 30);
  } else if (currentDay > 0) {
    dailyDiscretionaryExpensePaise = Math.round(monthExpenseToDatePaise / currentDay);
  }

  const projectedDiscretionaryRemainingPaise =
    dailyDiscretionaryExpensePaise * remainingDaysInMonth;

  const activeRecurring = recurringRes.rows;
  const upcomingRecurringBills = activeRecurring.filter((r) => r.type === 'expense');
  const upcomingRecurringIncome = activeRecurring.filter((r) => r.type === 'income');

  const expectedUpcomingRecurringExpensesPaise = upcomingRecurringBills.reduce(
    (sum, item) => sum + Number(item.amount_paise),
    0
  );
  const expectedUpcomingRecurringIncomePaise = upcomingRecurringIncome.reduce(
    (sum, item) => sum + Number(item.amount_paise),
    0
  );

  const expectedUpcomingExpensesPaise =
    expectedUpcomingRecurringExpensesPaise + projectedDiscretionaryRemainingPaise;

  const estimatedEndOfMonthBalancePaise =
    currentBalancePaise +
    expectedUpcomingRecurringIncomePaise -
    expectedUpcomingExpensesPaise;

  const lowBalanceBufferPaise = Math.round(averageMonthlyExpensePaise * 0.1);
  const shortageRisk =
    estimatedEndOfMonthBalancePaise < 0 ||
    (averageMonthlyExpensePaise > 0 &&
      estimatedEndOfMonthBalancePaise < lowBalanceBufferPaise);

  const shortageAmountPaise =
    estimatedEndOfMonthBalancePaise < 0
      ? Math.abs(estimatedEndOfMonthBalancePaise)
      : 0;

  if (shortageRisk && estimatedEndOfMonthBalancePaise < 0) {
    await createDeduplicatedNotification({
      userId,
      type: 'cashflow_shortage',
      title: 'Projected month-end cashflow shortage',
      message: `Based on recurring bills and historical spending, your projected month-end balance is ${formatINR(estimatedEndOfMonthBalancePaise)}.`,
      dedupKey: `cashflow_shortage:${year}-${month}`
    });
  }

  return {
    isProjection: true,
    disclaimer:
      'Projection only — rule-based estimate calculated from your historical cashflow and scheduled recurring items, not a guaranteed financial outcome.',
    period: {
      year,
      month,
      asOfDate: todayStart.toISOString(),
      daysInMonth,
      remainingDaysInMonth
    },
    metrics: {
      currentBalancePaise,
      monthIncomeToDatePaise,
      monthExpenseToDatePaise,
      expectedUpcomingRecurringIncomePaise,
      expectedUpcomingRecurringExpensesPaise,
      projectedDiscretionaryRemainingPaise,
      expectedUpcomingExpensesPaise,
      estimatedEndOfMonthBalancePaise,
      averageMonthlyIncomePaise,
      averageMonthlyExpensePaise,
      averageMonthlySavingsPaise
    },
    shortageAlert: {
      hasRisk: shortageRisk,
      severity:
        estimatedEndOfMonthBalancePaise < 0
          ? 'critical'
          : shortageRisk
            ? 'warning'
            : 'healthy',
      shortageAmountPaise,
      message:
        estimatedEndOfMonthBalancePaise < 0
          ? `Projected deficit of ${formatINR(shortageAmountPaise)} by month-end if current spending pace and scheduled bills hold.`
          : shortageRisk
            ? `Projected month-end balance (${formatINR(estimatedEndOfMonthBalancePaise)}) is below your 10% monthly expense buffer (${formatINR(lowBalanceBufferPaise)}).`
            : `Projected month-end cashflow looks healthy with an estimated balance of ${formatINR(estimatedEndOfMonthBalancePaise)}.`
    },
    upcomingItems: activeRecurring.map((item) => ({
      id: item.id,
      title: item.title,
      type: item.type,
      kind: item.kind,
      amountPaise: Number(item.amount_paise),
      nextDueDate: item.next_due_date
    })),
    methodology: [
      `Trailing baseline computed from ${monthBuckets.size} full calendar month(s) of transaction history.`,
      `Discretionary daily spending rate estimated at ${formatINR(dailyDiscretionaryExpensePaise)}/day × ${remainingDaysInMonth} remaining day(s).`,
      `Includes ${upcomingRecurringBills.length} scheduled recurring expense(s) totaling ${formatINR(expectedUpcomingRecurringExpensesPaise)} due before month-end.`
    ]
  };
}
