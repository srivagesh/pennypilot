export type ThemePreference = 'light' | 'dark' | 'system';
export type CategoryType = 'income' | 'expense';
export type TransactionType = 'income' | 'expense';
export type PaymentMethod = 'cash' | 'upi' | 'card' | 'bank_transfer';
export type GoalCategory =
  | 'emergency_fund'
  | 'laptop'
  | 'education'
  | 'travel'
  | 'personal_savings'
  | 'other';
export type GoalStatus = 'active' | 'completed' | 'paused';
export type RecurringKind = 'rent' | 'subscription' | 'bill' | 'emi' | 'income' | 'other';
export type NotificationType =
  | 'budget_warning'
  | 'budget_exceeded'
  | 'recurring_due'
  | 'cashflow_shortage'
  | 'goal_milestone';
