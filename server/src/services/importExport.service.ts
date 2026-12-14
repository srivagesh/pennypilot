import crypto from 'crypto';
import { parse } from 'csv-parse/sync';
import { query } from '../config/db';
import { PaymentMethod, TransactionType } from '../types/domain';
import { ApiError } from '../utils/ApiError';
import { getMonthRange } from '../utils/date';
import {
  paiseToDecimalString,
  parseCsvAmountToPaise,
  rupeesToPaise
} from '../utils/money';
import { escapeCsvCell } from '../utils/sanitize';
import {
  evaluateBudgetAlertsForCategory,
  listBudgetsWithStats
} from './budget.service';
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
  if (
    cleaned === 'bank' ||
    cleaned === 'transfer' ||
    cleaned === 'neft' ||
    cleaned === 'imps'
  ) {
    return 'bank_transfer';
  }
  if (VALID_METHODS.has(cleaned as PaymentMethod)) {
    return cleaned as PaymentMethod;
  }
  return null;
}

export async function previewCsvTransactions(userId: string, csvBuffer: Buffer) {
  let records: Array<Record<string, string>>;
  try {
    records = parse(csvBuffer, {
      columns: (headers: string[]) => headers.map(normalizeHeaderKey),
      skip_empty_lines: true,
      trim: true,
      bom: true
    }) as Array<Record<string, string>>;
  } catch {
    throw new ApiError(
      400,
      'Failed to parse CSV file. Verify formatting and headers.',
      'CSV_PARSE_ERROR'
    );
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
    const rowNumber = index + 2;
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

    const categoryName = (
      rawRow.category ||
      rawRow.categoryname ||
      'Uncategorized'
    ).trim();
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
      userId,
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

  const existingSet = new Set<string>();
  if (fingerprintsToCheck.length > 0) {
    const placeholders = fingerprintsToCheck.map((_, i) => `$${i + 2}`).join(', ');
    const existingRes = await query<{ dedup_fingerprint: string }>(
      `SELECT dedup_fingerprint FROM pennypilot.transactions
       WHERE user_id = $1 AND dedup_fingerprint IN (${placeholders})`,
      [userId, ...fingerprintsToCheck]
    );
    for (const r of existingRes.rows) {
      if (r.dedup_fingerprint) existingSet.add(r.dedup_fingerprint);
    }
  }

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
  userId: string,
  rows: Array<{
    date: Date;
    type: TransactionType;
    amount: number;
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
      userId,
      date: r.date,
      type: r.type,
      amountPaise: r.amount,
      title: r.title
    })
  );

  const existingSet = new Set<string>();
  if (fingerprints.length > 0) {
    const placeholders = fingerprints.map((_, i) => `$${i + 2}`).join(', ');
    const existingRes = await query<{ dedup_fingerprint: string }>(
      `SELECT dedup_fingerprint FROM pennypilot.transactions
       WHERE user_id = $1 AND dedup_fingerprint IN (${placeholders})`,
      [userId, ...fingerprints]
    );
    for (const r of existingRes.rows) {
      if (r.dedup_fingerprint) existingSet.add(r.dedup_fingerprint);
    }
  }

  const categoryCache = new Map<string, string>();
  const budgetChecks = new Set<string>();
  let importedCount = 0;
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
      categoryId = category.id;
      categoryCache.set(catKey, categoryId);
    }

    await query(
      `INSERT INTO pennypilot.transactions
         (id, user_id, type, amount_paise, category_id, title, description, payment_method, date, is_recurring, import_batch_id, dedup_fingerprint)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, false, $10, $11)`,
      [
        crypto.randomUUID(),
        userId,
        row.type,
        row.amount,
        categoryId,
        row.title,
        row.description,
        row.paymentMethod,
        row.date,
        importBatchId,
        fp
      ]
    );

    importedCount += 1;
    if (row.type === 'expense') {
      budgetChecks.add(
        `${categoryId}|${row.date.getUTCFullYear()}|${row.date.getUTCMonth() + 1}`
      );
    }
  }

  for (const key of budgetChecks) {
    const [catId, yr, mo] = key.split('|');
    await evaluateBudgetAlertsForCategory(userId, catId, Number(yr), Number(mo));
  }

  return {
    importBatchId,
    importedCount,
    skippedDuplicates
  };
}

export async function exportTransactionsCsv(
  userId: string,
  filter: { startDate?: Date; endDate?: Date; type?: TransactionType }
): Promise<string> {
  const conditions: string[] = ['t.user_id = $1'];
  const params: unknown[] = [userId];
  let idx = 2;

  if (filter.type) {
    conditions.push(`t.type = $${idx++}`);
    params.push(filter.type);
  }
  if (filter.startDate) {
    conditions.push(`t.date >= $${idx++}`);
    params.push(filter.startDate);
  }
  if (filter.endDate) {
    conditions.push(`t.date <= $${idx++}`);
    params.push(filter.endDate);
  }

  const res = await query<{
    date: Date;
    type: TransactionType;
    title: string;
    cat_name: string;
    amount_paise: string | number;
    payment_method: PaymentMethod;
    description: string;
    is_recurring: boolean;
  }>(
    `SELECT t.date, t.type, t.title, c.name AS cat_name, t.amount_paise,
            t.payment_method, t.description, t.is_recurring
     FROM pennypilot.transactions t
     JOIN pennypilot.categories c ON c.id = t.category_id
     WHERE ${conditions.join(' AND ')}
     ORDER BY t.date DESC`,
    params
  );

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

  const lines = res.rows.map((tx) =>
    [
      escapeCsvCell(new Date(tx.date).toISOString().slice(0, 10)),
      escapeCsvCell(tx.type),
      escapeCsvCell(tx.title),
      escapeCsvCell(tx.cat_name || 'Uncategorized'),
      escapeCsvCell(paiseToDecimalString(Number(tx.amount_paise))),
      escapeCsvCell(tx.payment_method),
      escapeCsvCell(tx.description),
      escapeCsvCell(tx.is_recurring ? 'Yes' : 'No')
    ].join(',')
  );

  return [header, ...lines].join('\n');
}

export async function exportFinancialReportCsv(
  userId: string,
  month?: number,
  year?: number
): Promise<string> {
  const now = new Date();
  const targetMonth = month ?? now.getUTCMonth() + 1;
  const targetYear = year ?? now.getUTCFullYear();
  const { start, end } = getMonthRange(targetYear, targetMonth);

  const [totalsRes, categoryRes, budgets] = await Promise.all([
    query<{ type: TransactionType; total_paise: string }>(
      `SELECT type, COALESCE(SUM(amount_paise), 0)::text AS total_paise
       FROM pennypilot.transactions
       WHERE user_id = $1 AND date >= $2 AND date <= $3
       GROUP BY type`,
      [userId, start, end]
    ),
    query<{ category_name: string; total_paise: string; count: string }>(
      `SELECT c.name AS category_name, COALESCE(SUM(t.amount_paise), 0)::text AS total_paise,
              COUNT(*)::text AS count
       FROM pennypilot.transactions t
       JOIN pennypilot.categories c ON c.id = t.category_id
       WHERE t.user_id = $1 AND t.type = 'expense' AND t.date >= $2 AND t.date <= $3
       GROUP BY c.name
       ORDER BY SUM(t.amount_paise) DESC`,
      [userId, start, end]
    ),
    listBudgetsWithStats(userId, targetMonth, targetYear)
  ]);

  const incomePaise = Number(
    totalsRes.rows.find((t) => t.type === 'income')?.total_paise || '0'
  );
  const expensePaise = Number(
    totalsRes.rows.find((t) => t.type === 'expense')?.total_paise || '0'
  );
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
    ...categoryRes.rows.map((c) =>
      [
        escapeCsvCell(c.category_name),
        escapeCsvCell(c.count),
        escapeCsvCell(paiseToDecimalString(Number(c.total_paise)))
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

  void rupeesToPaise;
  return lines.join('\n');
}
