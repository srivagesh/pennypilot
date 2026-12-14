import mongoose from 'mongoose';
import { RecurringPayment } from '../models/RecurringPayment';
import { Transaction } from '../models/Transaction';
import { getDaysInMonth, getMonthRange, startOfUtcDay } from '../utils/date';
import { formatINR } from '../utils/money';
import { createDeduplicatedNotification } from './notification.service';

export async function getCashflowForecast(
  userId: mongoose.Types.ObjectId,
  referenceDate: Date = new Date()
) {
  const year = referenceDate.getUTCFullYear();
  const month = referenceDate.getUTCMonth() + 1;
  const currentDay = referenceDate.getUTCDate();
  const daysInMonth = getDaysInMonth(year, month);
  const remainingDaysInMonth = Math.max(0, daysInMonth - currentDay);

  const currentMonthRange = getMonthRange(year, month);
  const todayStart = startOfUtcDay(referenceDate);

  // Trailing 3 full calendar months for historical baseline
  const threeMonthsAgoStart = new Date(Date.UTC(year, month - 4, 1, 0, 0, 0, 0));
  const lastFullMonthEnd = new Date(Date.UTC(year, month - 1, 0, 23, 59, 59, 999));

  const [allTimeAgg, currentMonthAgg, trailingHistoryAgg, activeRecurring] =
    await Promise.all([
      Transaction.aggregate<{ _id: 'income' | 'expense'; totalPaise: number }>([
        { $match: { userId } },
        { $group: { _id: '$type', totalPaise: { $sum: '$amountPaise' } } }
      ]),
      Transaction.aggregate<{ _id: 'income' | 'expense'; totalPaise: number }>([
        {
          $match: {
            userId,
            date: { $gte: currentMonthRange.start, $lte: currentMonthRange.end }
          }
        },
        { $group: { _id: '$type', totalPaise: { $sum: '$amountPaise' } } }
      ]),
      Transaction.aggregate<{
        _id: {
          year: number;
          month: number;
          type: 'income' | 'expense';
          isRecurring: boolean;
        };
        totalPaise: number;
      }>([
        {
          $match: {
            userId,
            date: { $gte: threeMonthsAgoStart, $lte: lastFullMonthEnd }
          }
        },
        {
          $group: {
            _id: {
              year: { $year: '$date' },
              month: { $month: '$date' },
              type: '$type',
              isRecurring: '$isRecurring'
            },
            totalPaise: { $sum: '$amountPaise' }
          }
        }
      ]),
      RecurringPayment.find({
        userId,
        isActive: true,
        nextDueDate: { $lte: currentMonthRange.end }
      })
        .populate('categoryId', 'name color')
        .sort({ nextDueDate: 1 })
    ]);

  const allTimeIncome = allTimeAgg.find((t) => t._id === 'income')?.totalPaise ?? 0;
  const allTimeExpense = allTimeAgg.find((t) => t._id === 'expense')?.totalPaise ?? 0;
  const currentBalancePaise = allTimeIncome - allTimeExpense;

  const monthIncomeToDatePaise =
    currentMonthAgg.find((t) => t._id === 'income')?.totalPaise ?? 0;
  const monthExpenseToDatePaise =
    currentMonthAgg.find((t) => t._id === 'expense')?.totalPaise ?? 0;

  // Compute historical monthly averages across active trailing months (up to 3)
  const monthBuckets = new Map<
    string,
    { income: number; totalExpense: number; nonRecurringExpense: number }
  >();
  for (const row of trailingHistoryAgg) {
    const key = `${row._id.year}-${row._id.month}`;
    const entry = monthBuckets.get(key) ?? {
      income: 0,
      totalExpense: 0,
      nonRecurringExpense: 0
    };
    if (row._id.type === 'income') {
      entry.income += row.totalPaise;
    } else {
      entry.totalExpense += row.totalPaise;
      if (!row._id.isRecurring) {
        entry.nonRecurringExpense += row.totalPaise;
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

  // Daily discretionary burn rate: fallback to current month daily pace if no trailing history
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

  // Upcoming scheduled recurring payments due in remaining days (or overdue this cycle)
  const upcomingRecurringBills = activeRecurring.filter((r) => r.type === 'expense');
  const upcomingRecurringIncome = activeRecurring.filter((r) => r.type === 'income');

  const expectedUpcomingRecurringExpensesPaise = upcomingRecurringBills.reduce(
    (sum, item) => sum + item.amountPaise,
    0
  );
  const expectedUpcomingRecurringIncomePaise = upcomingRecurringIncome.reduce(
    (sum, item) => sum + item.amountPaise,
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
    estimatedEndOfMonthBalancePaise < 0 ? Math.abs(estimatedEndOfMonthBalancePaise) : 0;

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
      id: item._id.toString(),
      title: item.title,
      type: item.type,
      kind: item.kind,
      amountPaise: item.amountPaise,
      nextDueDate: item.nextDueDate
    })),
    methodology: [
      `Trailing baseline computed from ${monthBuckets.size} full calendar month(s) of transaction history.`,
      `Discretionary daily spending rate estimated at ${formatINR(dailyDiscretionaryExpensePaise)}/day × ${remainingDaysInMonth} remaining day(s).`,
      `Includes ${upcomingRecurringBills.length} scheduled recurring expense(s) totaling ${formatINR(expectedUpcomingRecurringExpensesPaise)} due before month-end.`
    ]
  };
}
