export type ThemePreference = 'light' | 'dark' | 'system';
export type TransactionType = 'income' | 'expense';
export type PaymentMethod = 'cash' | 'upi' | 'card' | 'bank_transfer';
export type GoalCategory =
  | 'emergency_fund'
  | 'laptop'
  | 'education'
  | 'travel'
  | 'personal_savings'
  | 'other';
export type RecurringKind = 'rent' | 'subscription' | 'bill' | 'emi' | 'income' | 'other';
export type RecurringFrequency = 'weekly' | 'monthly' | 'quarterly' | 'yearly';

export interface User {
  id: string;
  name: string;
  email: string;
  currency: string;
  monthlyIncomeTargetPaise: number;
  themePreference: ThemePreference;
  createdAt?: string;
  updatedAt?: string;
}

export interface Category {
  _id: string;
  name: string;
  type: TransactionType;
  icon: string;
  color: string;
  isDefault: boolean;
}

export interface Transaction {
  _id: string;
  type: TransactionType;
  amountPaise: number;
  categoryId: Category | string;
  title: string;
  description: string;
  paymentMethod: PaymentMethod;
  date: string;
  isRecurring: boolean;
  recurringPaymentId?: string | null;
  createdAt: string;
}

export interface PaginationMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface BudgetWithStats {
  id: string;
  categoryId: string;
  categoryName: string;
  categoryColor: string;
  categoryIcon: string;
  month: number;
  year: number;
  limitPaise: number;
  spentPaise: number;
  remainingPaise: number;
  utilizationPercent: number;
  previousMonthSpentPaise: number;
  monthOverMonthDeltaPaise: number;
  alertThresholdPercent: number;
  status: 'ok' | 'warning' | 'exceeded';
}

export interface FinancialGoal {
  id: string;
  title: string;
  category: GoalCategory;
  targetAmountPaise: number;
  savedAmountPaise: number;
  remainingPaise: number;
  progressPercent: number;
  targetDate: string | null;
  status: 'active' | 'completed' | 'paused';
  contributions: Array<{
    id?: string;
    amountPaise: number;
    note: string;
    date: string;
  }>;
}

export interface RecurringPayment {
  id: string;
  title: string;
  kind: RecurringKind;
  type: TransactionType;
  amountPaise: number;
  categoryId: Category | string;
  paymentMethod: PaymentMethod;
  frequency: RecurringFrequency;
  startDate: string;
  nextDueDate: string;
  lastPaidDate: string | null;
  reminderDaysBefore: number;
  isActive: boolean;
  notes: string;
  daysUntilDue: number;
  dueStatus: 'overdue' | 'due_soon' | 'upcoming' | 'paused';
}

export interface NotificationItem {
  _id: string;
  type:
    | 'budget_warning'
    | 'budget_exceeded'
    | 'recurring_due'
    | 'cashflow_shortage'
    | 'goal_milestone';
  title: string;
  message: string;
  isRead: boolean;
  createdAt: string;
}

export interface DashboardSummary {
  period: { month: number; year: number };
  summary: {
    totalBalancePaise: number;
    monthlyIncomePaise: number;
    monthlyExpensePaise: number;
    monthlySavingsPaise: number;
    savingsRatePercent: number;
  };
  monthlyCashflow: Array<{
    year: number;
    month: number;
    label: string;
    incomePaise: number;
    expensePaise: number;
    savingsPaise: number;
  }>;
  spendingByCategory: Array<{
    categoryId: string;
    categoryName: string;
    categoryColor: string;
    totalPaise: number;
    count: number;
    sharePercent: number;
  }>;
  recentTransactions: Transaction[];
  upcomingRecurring: RecurringPayment[];
  unreadNotificationsCount: number;
}

export interface AnalyticsReport {
  period: 'weekly' | 'monthly' | 'yearly';
  trends: Array<{
    label: string;
    incomePaise: number;
    expensePaise: number;
    savingsPaise: number;
  }>;
  categoryAnalysis: Array<{
    categoryId: string;
    categoryName: string;
    categoryColor: string;
    totalPaise: number;
    count: number;
    sharePercent: number;
  }>;
  highestSpendingCategories: Array<{
    categoryId: string;
    categoryName: string;
    categoryColor: string;
    totalPaise: number;
    count: number;
    sharePercent: number;
  }>;
  paymentMethodBreakdown: Array<{
    paymentMethod: PaymentMethod;
    totalPaise: number;
    count: number;
    sharePercent: number;
  }>;
  monthOverMonth: {
    currentLabel: string;
    previousLabel: string;
    income: {
      currentPaise: number;
      previousPaise: number;
      deltaPaise: number;
      deltaPercent: number;
    };
    expense: {
      currentPaise: number;
      previousPaise: number;
      deltaPaise: number;
      deltaPercent: number;
    };
    savings: {
      currentPaise: number;
      previousPaise: number;
      deltaPaise: number;
    };
  };
}

export interface CashflowForecast {
  isProjection: true;
  disclaimer: string;
  period: {
    year: number;
    month: number;
    asOfDate: string;
    daysInMonth: number;
    remainingDaysInMonth: number;
  };
  metrics: {
    currentBalancePaise: number;
    monthIncomeToDatePaise: number;
    monthExpenseToDatePaise: number;
    expectedUpcomingRecurringIncomePaise: number;
    expectedUpcomingRecurringExpensesPaise: number;
    projectedDiscretionaryRemainingPaise: number;
    expectedUpcomingExpensesPaise: number;
    estimatedEndOfMonthBalancePaise: number;
    averageMonthlyIncomePaise: number;
    averageMonthlyExpensePaise: number;
    averageMonthlySavingsPaise: number;
  };
  shortageAlert: {
    hasRisk: boolean;
    severity: 'critical' | 'warning' | 'healthy';
    shortageAmountPaise: number;
    message: string;
  };
  upcomingItems: Array<{
    id: string;
    title: string;
    type: TransactionType;
    kind: RecurringKind;
    amountPaise: number;
    nextDueDate: string;
  }>;
  methodology: string[];
}

export interface CsvPreviewRow {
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

export interface CsvPreviewResponse {
  totalRows: number;
  validCount: number;
  duplicateCount: number;
  invalidCount: number;
  rows: CsvPreviewRow[];
}
