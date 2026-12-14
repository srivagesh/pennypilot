import crypto from 'crypto';
import { parse } from 'csv-parse/sync';
import mongoose from 'mongoose';
import { PaymentMethod, Transaction, TransactionType } from '../models/Transaction';
import { ApiError } from '../utils/ApiError';
import { getMonthRange } from '../utils/date';
import {
  paiseToDecimalString,
  parseCsvAmountToPaise,
  rupeesToPaise
} from '../utils/money';
import { escapeCsvCell } from '../utils/sanitize';
import { evaluateBudgetAlertsForCategory, listBudgetsWithStats } from './budget.service';
import { resolveOrCreateCategoryByName } from './category.service';
import { buildTransactionFingerprint } from './transaction.service';

const VALID_METHODS = new Set<PaymentMethod>([
  'cash',
  'upi',
  'card',
  'bank_transfer'
]);

const MAX_IMPORT_ROWS = 500;

export interface ParsedCsvRowPreview {
  rowNumber: number;
  status: 'valid' | 'duplicate' | 'invalid';
  errors: string[];
  duplicateReason?: string;
  normalized?: {
    date: string;
    type: TransactionType;
    amount: string;
    amountPaise: number;
    categoryName: string;
    title: string;
    description: string;
    paymentMethod: PaymentMethod;
  };
}

function normalizeHeaderKey(header: string): string {
  return header.trim().toLowerCase().replace(/[\s_-]+/g, '');
}

function normalizePaymentMethod(raw: string): PaymentMethod | null {
  const cleaned = raw.trim().toLowerCase().replace(/[\s-]+/g, '_');
  if (cleaned === 'bank' || cleaned === 'transfer' || cleaned === 'neft' || cleaned === 'imps') {
    return 'bank_transfer';
  }
  if (VALID_METHODS.has(cleaned as PaymentMethod)) {
    return cleaned as PaymentMethod;
  }
  return null;
}

export async function previewCsvTransactions(
  userId: mongoose.Types.ObjectId,
  csvBuffer: Buffer
) {
  let records: Array<Record<string, string>>;
  try {
    records = parse(csvBuffer, {
      columns: (headers: string[]) => headers.map(normalizeHeaderKey),
      skip_empty_lines: true,
      trim: true,
      bom: true
    }) as Array<Record<string, string>>;
  } catch {
    throw new ApiError(400, 'Failed to parse CSV file. Verify formatting and headers.', 'CSV_PARSE_ERROR');
  }

  if (records.length === 0) {
    throw new ApiError(400, 'CSV file contains no data rows', 'CSV_EMPTY');
  }
  if (records.length > MAX_IMPORT_ROWS) {
    throw new ApiError(
      400,
      `CSV import is capped at ${MAX_IMPORT_ROWS} rows per upload`,
      'CSV_ROW_LIMIT'
    );
  }

  const parsedRows: ParsedCsvRowPreview[] = [];
  const fingerprintsToCheck: string[] = [];
  const rowFingerprints = new Map<number, string>();
  const seenInFile = new Set<string>();

  records.forEach((rawRow, index) => {
    const rowNumber = index + 2; // 1-based + header row
    const errors: string[] = [];

    const rawDate = rawRow.date || rawRow.transactiondate || '';
    const parsedDate = new Date(rawDate);
    if (!rawDate || Number.isNaN(parsedDate.getTime())) {
      errors.push('Invalid or missing date');
    }

    const rawType = (rawRow.type || '').trim().toLowerCase();
    if (rawType !== 'income' && rawType !== 'expense') {
      errors.push('Type must be "income" or "expense"');
    }

    const rawAmount = rawRow.amount || rawRow.amountinr || '';
    let amountPaise = 0;
    try {
      amountPaise = parseCsvAmountToPaise(rawAmount);
      if (amountPaise <= 0) errors.push('Amount must be greater than 0');
    } catch {
      errors.push('Invalid monetary amount');
    }

    const title = (rawRow.title || rawRow.description || rawRow.merchant || '').trim();
    if (!title) {
      errors.push('Title is required');
    }

    const categoryName = (rawRow.category || rawRow.categoryname || 'Uncategorized').trim();
    const description = (rawRow.description || rawRow.notes || '').trim();
    const paymentMethod = normalizePaymentMethod(
      rawRow.paymentmethod || rawRow.method || 'upi'
    );
    if (!paymentMethod) {
      errors.push('Payment method must be cash, upi, card, or bank_transfer');
    }

    if (errors.length > 0) {
      parsedRows.push({ rowNumber, status: 'invalid', errors });
      return;
    }

    const type = rawType as TransactionType;
    const fp = buildTransactionFingerprint({
      userId: userId.toString(),
      date: parsedDate,
      type,
      amountPaise,
      title
    });

    fingerprintsToCheck.push(fp);
    rowFingerprints.set(rowNumber, fp);

    parsedRows.push({
      rowNumber,
      status: 'valid',
      errors: [],
      normalized: {
        date: parsedDate.toISOString().slice(0, 10),
        type,
        amount: paiseToDecimalString(amountPaise),
        amountPaise,
        categoryName,
        title: title.slice(0, 120),
        description: description.slice(0, 500),
        paymentMethod: paymentMethod!
      }
    });
  });

  const existingDocs = await Transaction.find({
    userId,
    dedupFingerprint: { $in: fingerprintsToCheck }
  }).select('dedupFingerprint');
  const existingSet = new Set(
    existingDocs.map((d) => d.dedupFingerprint).filter((v): v is string => Boolean(v))
  );

  for (const row of parsedRows) {
    if (row.status !== 'valid') continue;
    const fp = rowFingerprints.get(row.rowNumber)!;
    if (existingSet.has(fp)) {
      row.status = 'duplicate';
      row.duplicateReason = 'Matches an existing transaction in your ledger';
    } else if (seenInFile.has(fp)) {
      row.status = 'duplicate';
      row.duplicateReason = 'Duplicate row within the uploaded CSV file';
    } else {
      seenInFile.add(fp);
    }
  }

  return {
    totalRows: parsedRows.length,
    validCount: parsedRows.filter((r) => r.status === 'valid').length,
    duplicateCount: parsedRows.filter((r) => r.status === 'duplicate').length,
    invalidCount: parsedRows.filter((r) => r.status === 'invalid').length,
    rows: parsedRows
  };
}

export async function commitCsvTransactions(
  userId: mongoose.Types.ObjectId,
  rows: Array<{
    date: Date;
    type: TransactionType;
    amount: number; // already transformed to paise
    categoryName: string;
    title: string;
    description: string;
    paymentMethod: PaymentMethod;
  }>,
  skipDuplicates: boolean
) {
  const importBatchId = crypto.randomUUID();
  const fingerprints = rows.map((r) =>
    buildTransactionFingerprint({
      userId: userId.toString(),
      date: r.date,
      type: r.type,
      amountPaise: r.amount,
      title: r.title
    })
  );

  const existingDocs = await Transaction.find({
    userId,
    dedupFingerprint: { $in: fingerprints }
  }).select('dedupFingerprint');
  const existingSet = new Set(
    existingDocs.map((d) => d.dedupFingerprint).filter((v): v is string => Boolean(v))
  );

  const categoryCache = new Map<string, mongoose.Types.ObjectId>();
  const docsToInsert: Array<Record<string, unknown>> = [];
  const budgetChecks = new Set<string>();
  let skippedDuplicates = 0;

  for (let i = 0; i < rows.length; i += 1) {
    const row = rows[i];
    const fp = fingerprints[i];

    if (skipDuplicates && existingSet.has(fp)) {
      skippedDuplicates += 1;
      continue;
    }
    existingSet.add(fp);

    const catKey = `${row.type}:${row.categoryName.toLowerCase()}`;
    let categoryId = categoryCache.get(catKey);
    if (!categoryId) {
      const category = await resolveOrCreateCategoryByName(
        userId,
        row.categoryName,
        row.type
      );
      categoryId = category._id;
      categoryCache.set(catKey, categoryId);
    }

    docsToInsert.push({
      userId,
      type: row.type,
      amountPaise: row.amount,
      categoryId,
      title: row.title,
      description: row.description,
      paymentMethod: row.paymentMethod,
      date: row.date,
      isRecurring: false,
      importBatchId,
      dedupFingerprint: fp
    });

    if (row.type === 'expense') {
      budgetChecks.add(
        `${categoryId.toString()}|${row.date.getUTCFullYear()}|${
          row.date.getUTCMonth() + 1
        }`
      );
    }
  }

  if (docsToInsert.length > 0) {
    await Transaction.insertMany(docsToInsert);
  }

  for (const key of budgetChecks) {
    const [catId, yr, mo] = key.split('|');
    await evaluateBudgetAlertsForCategory(
      userId,
      new mongoose.Types.ObjectId(catId),
      Number(yr),
      Number(mo)
    );
  }

  return {
    importBatchId,
    importedCount: docsToInsert.length,
    skippedDuplicates
  };
}

export async function exportTransactionsCsv(
  userId: mongoose.Types.ObjectId,
  filter: { startDate?: Date; endDate?: Date; type?: TransactionType }
): Promise<string> {
  const query: Record<string, unknown> = { userId };
  if (filter.type) query.type = filter.type;
  if (filter.startDate || filter.endDate) {
    const dateRange: Record<string, Date> = {};
    if (filter.startDate) dateRange.$gte = filter.startDate;
    if (filter.endDate) dateRange.$lte = filter.endDate;
    query.date = dateRange;
  }

  const transactions = await Transaction.find(query)
    .populate('categoryId', 'name')
    .sort({ date: -1 });

  const header = [
    'Date',
    'Type',
    'Title',
    'Category',
    'Amount (INR)',
    'Payment Method',
    'Description',
    'Recurring'
  ].join(',');

  const lines = transactions.map((tx) => {
    const catName =
      (tx.categoryId as unknown as { name?: string })?.name ?? 'Uncategorized';
    return [
      escapeCsvCell(tx.date.toISOString().slice(0, 10)),
      escapeCsvCell(tx.type),
      escapeCsvCell(tx.title),
      escapeCsvCell(catName),
      escapeCsvCell(paiseToDecimalString(tx.amountPaise)),
      escapeCsvCell(tx.paymentMethod),
      escapeCsvCell(tx.description),
      escapeCsvCell(tx.isRecurring ? 'Yes' : 'No')
    ].join(',');
  });

  return [header, ...lines].join('\n');
}

export async function exportFinancialReportCsv(
  userId: mongoose.Types.ObjectId,
  month?: number,
  year?: number
): Promise<string> {
  const now = new Date();
  const targetMonth = month ?? now.getUTCMonth() + 1;
  const targetYear = year ?? now.getUTCFullYear();
  const { start, end } = getMonthRange(targetYear, targetMonth);

  const [totalsAgg, categoryAgg, budgets] = await Promise.all([
    Transaction.aggregate<{ _id: 'income' | 'expense'; totalPaise: number }>([
      { $match: { userId, date: { $gte: start, $lte: end } } },
      { $group: { _id: '$type', totalPaise: { $sum: '$amountPaise' } } }
    ]),
    Transaction.aggregate<{ categoryName: string; totalPaise: number; count: number }>([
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
          as: 'cat'
        }
      },
      { $unwind: { path: '$cat', preserveNullAndEmptyArrays: true } },
      {
        $project: {
          _id: 0,
          categoryName: { $ifNull: ['$cat.name', 'Uncategorized'] },
          totalPaise: 1,
          count: 1
        }
      },
      { $sort: { totalPaise: -1 } }
    ]),
    listBudgetsWithStats(userId, targetMonth, targetYear)
  ]);

  const incomePaise = totalsAgg.find((t) => t._id === 'income')?.totalPaise ?? 0;
  const expensePaise = totalsAgg.find((t) => t._id === 'expense')?.totalPaise ?? 0;
  const savingsPaise = incomePaise - expensePaise;

  const lines: string[] = [
    `PennyPilot Financial Report,${targetYear}-${String(targetMonth).padStart(2, '0')}`,
    '',
    'Summary Metric,Amount (INR)',
    `Monthly Income,${escapeCsvCell(paiseToDecimalString(incomePaise))}`,
    `Monthly Expenses,${escapeCsvCell(paiseToDecimalString(expensePaise))}`,
    `Net Savings,${escapeCsvCell(paiseToDecimalString(savingsPaise))}`,
    '',
    'Expense Category,Transactions,Total Spent (INR)',
    ...categoryAgg.map((c) =>
      [
        escapeCsvCell(c.categoryName),
        escapeCsvCell(c.count),
        escapeCsvCell(paiseToDecimalString(c.totalPaise))
      ].join(',')
    ),
    '',
    'Budget Category,Limit (INR),Spent (INR),Remaining (INR),Utilization %,Status',
    ...budgets.map((b) =>
      [
        escapeCsvCell(b.categoryName),
        escapeCsvCell(paiseToDecimalString(b.limitPaise)),
        escapeCsvCell(paiseToDecimalString(b.spentPaise)),
        escapeCsvCell(paiseToDecimalString(b.remainingPaise)),
        escapeCsvCell(b.utilizationPercent),
        escapeCsvCell(b.status)
      ].join(',')
    )
  ];

  // Ensure helper import is referenced cleanly
  void rupeesToPaise;
  return lines.join('\n');
}
