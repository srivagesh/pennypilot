import mongoose from 'mongoose';
import { Notification } from '../models/Notification';
import { RecurringPayment } from '../models/RecurringPayment';
import { Transaction } from '../models/Transaction';
import { getMonthRange, getPreviousMonth } from '../utils/date';
import { calculateRatePercent } from '../utils/money';
import { formatRecurringResponse } from './recurring.service';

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
  userId: mongoose.Types.ObjectId,
  month?: number,
  year?: number
) {
  const now = new Date();
  const targetMonth = month ?? now.getUTCMonth() + 1;
  const targetYear = year ?? now.getUTCFullYear();

  const { start, end } = getMonthRange(targetYear, targetMonth);

  // 6-month window ending on targetMonth/targetYear
  const sixMonthStartDate = new Date(Date.UTC(targetYear, targetMonth - 6, 1, 0, 0, 0, 0));

  const [
    allTimeTotals,
    monthlyTotals,
    monthlyCategorySpend,
    sixMonthSeriesAgg,
    recentTransactions,
    upcomingRecurring,
    unreadNotificationsCount
  ] = await Promise.all([
    Transaction.aggregate<{ _id: 'income' | 'expense'; totalPaise: number }>([
      { $match: { userId } },
      { $group: { _id: '$type', totalPaise: { $sum: '$amountPaise' } } }
    ]),
    Transaction.aggregate<{ _id: 'income' | 'expense'; totalPaise: number }>([
      { $match: { userId, date: { $gte: start, $lte: end } } },
      { $group: { _id: '$type', totalPaise: { $sum: '$amountPaise' } } }
    ]),
    Transaction.aggregate<{
      categoryId: mongoose.Types.ObjectId;
      categoryName: string;
      categoryColor: string;
      totalPaise: number;
      count: number;
    }>([
      { $match: { userId, type: 'expense', date: { $gte: start, $lte: end } } },
      {
        $group: {
          _id: '$categoryId',
          totalPaise: { $sum: '$amountPaise' },
          count: { $sum: 1 }
        }
      },
      {
        $lookup: {
          from: 'categories',
          localField: '_id',
          foreignField: '_id',
          as: 'category'
        }
      },
      { $unwind: { path: '$category', preserveNullAndEmptyArrays: true } },
      {
        $project: {
          _id: 0,
          categoryId: '$_id',
          categoryName: { $ifNull: ['$category.name', 'Uncategorized'] },
          categoryColor: { $ifNull: ['$category.color', '#64748b'] },
          totalPaise: 1,
          count: 1
        }
      },
      { $sort: { totalPaise: -1 } }
    ]),
    Transaction.aggregate<{
      _id: { year: number; month: number; type: 'income' | 'expense' };
      totalPaise: number;
    }>([
      {
        $match: {
          userId,
          date: { $gte: sixMonthStartDate, $lte: end }
        }
      },
      {
        $group: {
          _id: {
            year: { $year: '$date' },
            month: { $month: '$date' },
            type: '$type'
          },
          totalPaise: { $sum: '$amountPaise' }
        }
      }
    ]),
    Transaction.find({ userId })
      .populate('categoryId', 'name type icon color')
      .sort({ date: -1, createdAt: -1 })
      .limit(6),
    RecurringPayment.find({ userId, isActive: true })
      .populate('categoryId', 'name type icon color')
      .sort({ nextDueDate: 1 })
      .limit(5),
    Notification.countDocuments({ userId, isRead: false })
  ]);

  const allTimeIncome =
    allTimeTotals.find((t) => t._id === 'income')?.totalPaise ?? 0;
  const allTimeExpense =
    allTimeTotals.find((t) => t._id === 'expense')?.totalPaise ?? 0;
  const totalBalancePaise = allTimeIncome - allTimeExpense;

  const monthlyIncomePaise =
    monthlyTotals.find((t) => t._id === 'income')?.totalPaise ?? 0;
  const monthlyExpensePaise =
    monthlyTotals.find((t) => t._id === 'expense')?.totalPaise ?? 0;
  const monthlySavingsPaise = monthlyIncomePaise - monthlyExpensePaise;
  const savingsRatePercent =
    monthlyIncomePaise > 0
      ? calculateRatePercent(monthlySavingsPaise, monthlyIncomePaise)
      : 0;

  // Build ordered 6-month series
  const monthlyCashflow = [];
  for (let offset = 5; offset >= 0; offset -= 1) {
    const d = new Date(Date.UTC(targetYear, targetMonth - 1 - offset, 1));
    const y = d.getUTCFullYear();
    const m = d.getUTCMonth() + 1;
    const incomePaise =
      sixMonthSeriesAgg.find(
        (r) => r._id.year === y && r._id.month === m && r._id.type === 'income'
      )?.totalPaise ?? 0;
    const expensePaise =
      sixMonthSeriesAgg.find(
        (r) => r._id.year === y && r._id.month === m && r._id.type === 'expense'
      )?.totalPaise ?? 0;

    monthlyCashflow.push({
      year: y,
      month: m,
      label: `${MONTH_NAMES[m - 1]} ${String(y).slice(-2)}`,
      incomePaise,
      expensePaise,
      savingsPaise: incomePaise - expensePaise
    });
  }

  const spendingByCategory = monthlyCategorySpend.map((item) => ({
    ...item,
    categoryId: item.categoryId.toString(),
    sharePercent: calculateRatePercent(item.totalPaise, monthlyExpensePaise)
  }));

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
    recentTransactions,
    upcomingRecurring: upcomingRecurring.map(formatRecurringResponse),
    unreadNotificationsCount
  };
}

export async function getAnalyticsReports(
  userId: mongoose.Types.ObjectId,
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
      Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), 23, 59, 59, 999)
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

  const [seriesAgg, categoryAgg, currentMonthAgg, prevMonthAgg, paymentMethodAgg] =
    await Promise.all([
      Transaction.aggregate<{
        _id: { year: number; bucket: number; type: 'income' | 'expense' };
        totalPaise: number;
      }>([
        { $match: { userId, date: { $gte: rangeStart, $lte: rangeEnd } } },
        {
          $group: {
            _id: {
              year:
                period === 'weekly'
                  ? { $isoWeekYear: '$date' }
                  : { $year: '$date' },
              bucket:
                period === 'weekly'
                  ? { $isoWeek: '$date' }
                  : period === 'monthly'
                    ? { $month: '$date' }
                    : { $year: '$date' },
              type: '$type'
            },
            totalPaise: { $sum: '$amountPaise' }
          }
        }
      ]),
      Transaction.aggregate<{
        categoryId: mongoose.Types.ObjectId;
        categoryName: string;
        categoryColor: string;
        totalPaise: number;
        count: number;
      }>([
        {
          $match: {
            userId,
            type: 'expense',
            date: { $gte: rangeStart, $lte: rangeEnd }
          }
        },
        {
          $group: {
            _id: '$categoryId',
            totalPaise: { $sum: '$amountPaise' },
            count: { $sum: 1 }
          }
        },
        {
          $lookup: {
            from: 'categories',
            localField: '_id',
            foreignField: '_id',
            as: 'category'
          }
        },
        { $unwind: { path: '$category', preserveNullAndEmptyArrays: true } },
        {
          $project: {
            _id: 0,
            categoryId: '$_id',
            categoryName: { $ifNull: ['$category.name', 'Uncategorized'] },
            categoryColor: { $ifNull: ['$category.color', '#64748b'] },
            totalPaise: 1,
            count: 1
          }
        },
        { $sort: { totalPaise: -1 } }
      ]),
      Transaction.aggregate<{ _id: 'income' | 'expense'; totalPaise: number }>([
        { $match: { userId, date: { $gte: currentRange.start, $lte: currentRange.end } } },
        { $group: { _id: '$type', totalPaise: { $sum: '$amountPaise' } } }
      ]),
      Transaction.aggregate<{ _id: 'income' | 'expense'; totalPaise: number }>([
        { $match: { userId, date: { $gte: prevRange.start, $lte: prevRange.end } } },
        { $group: { _id: '$type', totalPaise: { $sum: '$amountPaise' } } }
      ]),
      Transaction.aggregate<{
        _id: string;
        totalPaise: number;
        count: number;
      }>([
        {
          $match: {
            userId,
            type: 'expense',
            date: { $gte: rangeStart, $lte: rangeEnd }
          }
        },
        {
          $group: {
            _id: '$paymentMethod',
            totalPaise: { $sum: '$amountPaise' },
            count: { $sum: 1 }
          }
        },
        { $sort: { totalPaise: -1 } }
      ])
    ]);

  const trends: Array<{
    label: string;
    incomePaise: number;
    expensePaise: number;
    savingsPaise: number;
  }> = [];

  if (period === 'weekly') {
    const bucketMap = new Map<string, { income: number; expense: number }>();
    for (const row of seriesAgg) {
      const key = `${row._id.year}-W${String(row._id.bucket).padStart(2, '0')}`;
      const existing = bucketMap.get(key) ?? { income: 0, expense: 0 };
      if (row._id.type === 'income') existing.income += row.totalPaise;
      else existing.expense += row.totalPaise;
      bucketMap.set(key, existing);
    }

    // Build consecutive 12 weeks labels using ISO week calculation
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
    for (let y = targetYear - 4; y <= targetYear; y += 1) {
      const incomePaise =
        seriesAgg.find((r) => r._id.bucket === y && r._id.type === 'income')
          ?.totalPaise ?? 0;
      const expensePaise =
        seriesAgg.find((r) => r._id.bucket === y && r._id.type === 'expense')
          ?.totalPaise ?? 0;
      trends.push({
        label: String(y),
        incomePaise,
        expensePaise,
        savingsPaise: incomePaise - expensePaise
      });
    }
  } else {
    for (let offset = 11; offset >= 0; offset -= 1) {
      const d = new Date(Date.UTC(targetYear, targetMonth - 1 - offset, 1));
      const y = d.getUTCFullYear();
      const m = d.getUTCMonth() + 1;
      const incomePaise =
        seriesAgg.find(
          (r) => r._id.year === y && r._id.bucket === m && r._id.type === 'income'
        )?.totalPaise ?? 0;
      const expensePaise =
        seriesAgg.find(
          (r) => r._id.year === y && r._id.bucket === m && r._id.type === 'expense'
        )?.totalPaise ?? 0;
      trends.push({
        label: `${MONTH_NAMES[m - 1]} ${String(y).slice(-2)}`,
        incomePaise,
        expensePaise,
        savingsPaise: incomePaise - expensePaise
      });
    }
  }

  const totalPeriodExpensePaise = categoryAgg.reduce((acc, c) => acc + c.totalPaise, 0);
  const categoryAnalysis = categoryAgg.map((c) => ({
    ...c,
    categoryId: c.categoryId.toString(),
    sharePercent: calculateRatePercent(c.totalPaise, totalPeriodExpensePaise)
  }));

  const currentIncome =
    currentMonthAgg.find((t) => t._id === 'income')?.totalPaise ?? 0;
  const currentExpense =
    currentMonthAgg.find((t) => t._id === 'expense')?.totalPaise ?? 0;
  const currentSavings = currentIncome - currentExpense;

  const prevIncome = prevMonthAgg.find((t) => t._id === 'income')?.totalPaise ?? 0;
  const prevExpense = prevMonthAgg.find((t) => t._id === 'expense')?.totalPaise ?? 0;
  const prevSavings = prevIncome - prevExpense;

  return {
    period,
    trends,
    categoryAnalysis,
    highestSpendingCategories: categoryAnalysis.slice(0, 5),
    paymentMethodBreakdown: paymentMethodAgg.map((p) => ({
      paymentMethod: p._id,
      totalPaise: p.totalPaise,
      count: p.count,
      sharePercent: calculateRatePercent(p.totalPaise, totalPeriodExpensePaise)
    })),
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
