import {
  AnalyticsReport,
  BudgetWithStats,
  CashflowForecast,
  Category,
  CsvPreviewResponse,
  DashboardSummary,
  FinancialGoal,
  GoalCategory,
  NotificationItem,
  PaginationMeta,
  PaymentMethod,
  RecurringFrequency,
  RecurringKind,
  RecurringPayment,
  ThemePreference,
  Transaction,
  TransactionType,
  User
} from '../types';
import { apiClient } from './client';

interface ApiEnvelope<T> {
  success: boolean;
  message?: string;
  data: T;
  meta?: PaginationMeta;
}

export const authApi = {
  async register(payload: {
    name: string;
    email: string;
    password: string;
    monthlyIncomeTarget?: number;
  }) {
    const res = await apiClient.post<ApiEnvelope<{ user: User; token: string }>>(
      '/auth/register',
      payload
    );
    return res.data.data;
  },
  async login(payload: { email: string; password: string }) {
    const res = await apiClient.post<ApiEnvelope<{ user: User; token: string }>>(
      '/auth/login',
      payload
    );
    return res.data.data;
  },
  async getMe() {
    const res = await apiClient.get<ApiEnvelope<{ user: User }>>('/auth/me');
    return res.data.data.user;
  },
  async updateProfile(payload: {
    name?: string;
    monthlyIncomeTarget?: number;
    themePreference?: ThemePreference;
  }) {
    const res = await apiClient.patch<ApiEnvelope<{ user: User }>>(
      '/users/profile',
      payload
    );
    return res.data.data.user;
  },
  async changePassword(payload: { currentPassword: string; newPassword: string }) {
    const res = await apiClient.patch<ApiEnvelope<null>>('/users/password', payload);
    return res.data;
  }
};

export const categoryApi = {
  async list(type?: TransactionType) {
    const res = await apiClient.get<ApiEnvelope<Category[]>>('/categories', {
      params: type ? { type } : undefined
    });
    return res.data.data;
  },
  async create(payload: {
    name: string;
    type: TransactionType;
    icon?: string;
    color?: string;
  }) {
    const res = await apiClient.post<ApiEnvelope<Category>>('/categories', payload);
    return res.data.data;
  },
  async update(id: string, payload: { name?: string; icon?: string; color?: string }) {
    const res = await apiClient.patch<ApiEnvelope<Category>>(
      `/categories/${id}`,
      payload
    );
    return res.data.data;
  },
  async remove(id: string) {
    await apiClient.delete(`/categories/${id}`);
  }
};

export interface TransactionFilters {
  search?: string;
  type?: TransactionType | '';
  categoryId?: string;
  paymentMethod?: PaymentMethod | '';
  startDate?: string;
  endDate?: string;
  sortBy?: 'date' | 'amountPaise' | 'title' | 'createdAt';
  sortOrder?: 'asc' | 'desc';
  page?: number;
  limit?: number;
}

export const transactionApi = {
  async list(filters: TransactionFilters = {}) {
    const cleaned = Object.fromEntries(
      Object.entries(filters).filter(([, v]) => v !== '' && v !== undefined)
    );
    const res = await apiClient.get<ApiEnvelope<Transaction[]>>('/transactions', {
      params: cleaned
    });
    return {
      items: res.data.data,
      meta: res.data.meta!
    };
  },
  async getById(id: string) {
    const res = await apiClient.get<ApiEnvelope<Transaction>>(`/transactions/${id}`);
    return res.data.data;
  },
  async create(payload: {
    type: TransactionType;
    amount: number;
    categoryId: string;
    title: string;
    description?: string;
    paymentMethod: PaymentMethod;
    date: string;
    isRecurring?: boolean;
  }) {
    const res = await apiClient.post<ApiEnvelope<Transaction>>('/transactions', payload);
    return res.data.data;
  },
  async update(
    id: string,
    payload: Partial<{
      type: TransactionType;
      amount: number;
      categoryId: string;
      title: string;
      description: string;
      paymentMethod: PaymentMethod;
      date: string;
      isRecurring: boolean;
    }>
  ) {
    const res = await apiClient.patch<ApiEnvelope<Transaction>>(
      `/transactions/${id}`,
      payload
    );
    return res.data.data;
  },
  async remove(id: string) {
    await apiClient.delete(`/transactions/${id}`);
  }
};

export const budgetApi = {
  async list(month?: number, year?: number) {
    const res = await apiClient.get<ApiEnvelope<BudgetWithStats[]>>('/budgets', {
      params: { month, year }
    });
    return res.data.data;
  },
  async create(payload: {
    categoryId: string;
    month: number;
    year: number;
    limit: number;
    alertThresholdPercent?: number;
  }) {
    const res = await apiClient.post<ApiEnvelope<BudgetWithStats>>('/budgets', payload);
    return res.data.data;
  },
  async update(
    id: string,
    payload: { limit?: number; alertThresholdPercent?: number }
  ) {
    const res = await apiClient.patch<ApiEnvelope<BudgetWithStats>>(
      `/budgets/${id}`,
      payload
    );
    return res.data.data;
  },
  async remove(id: string) {
    await apiClient.delete(`/budgets/${id}`);
  }
};

export const goalApi = {
  async list() {
    const res = await apiClient.get<ApiEnvelope<FinancialGoal[]>>('/goals');
    return res.data.data;
  },
  async create(payload: {
    title: string;
    category: GoalCategory;
    targetAmount: number;
    savedAmount?: number;
    targetDate?: string | null;
  }) {
    const res = await apiClient.post<ApiEnvelope<FinancialGoal>>('/goals', payload);
    return res.data.data;
  },
  async update(
    id: string,
    payload: Partial<{
      title: string;
      category: GoalCategory;
      targetAmount: number;
      targetDate: string | null;
      status: 'active' | 'completed' | 'paused';
    }>
  ) {
    const res = await apiClient.patch<ApiEnvelope<FinancialGoal>>(
      `/goals/${id}`,
      payload
    );
    return res.data.data;
  },
  async contribute(
    id: string,
    payload: { amount: number; note?: string; date?: string }
  ) {
    const res = await apiClient.post<ApiEnvelope<FinancialGoal>>(
      `/goals/${id}/contribute`,
      payload
    );
    return res.data.data;
  },
  async remove(id: string) {
    await apiClient.delete(`/goals/${id}`);
  }
};

export const recurringApi = {
  async list() {
    const res = await apiClient.get<ApiEnvelope<RecurringPayment[]>>('/recurring');
    return res.data.data;
  },
  async create(payload: {
    title: string;
    kind: RecurringKind;
    type: TransactionType;
    amount: number;
    categoryId: string;
    paymentMethod: PaymentMethod;
    frequency: RecurringFrequency;
    startDate: string;
    nextDueDate?: string;
    reminderDaysBefore?: number;
    notes?: string;
  }) {
    const res = await apiClient.post<ApiEnvelope<RecurringPayment>>(
      '/recurring',
      payload
    );
    return res.data.data;
  },
  async update(
    id: string,
    payload: Partial<{
      title: string;
      kind: RecurringKind;
      type: TransactionType;
      amount: number;
      categoryId: string;
      paymentMethod: PaymentMethod;
      frequency: RecurringFrequency;
      nextDueDate: string;
      reminderDaysBefore: number;
      isActive: boolean;
      notes: string;
    }>
  ) {
    const res = await apiClient.patch<ApiEnvelope<RecurringPayment>>(
      `/recurring/${id}`,
      payload
    );
    return res.data.data;
  },
  async recordPayment(
    id: string,
    payload: { paidDate?: string; amount?: number; note?: string } = {}
  ) {
    const res = await apiClient.post<
      ApiEnvelope<{ recurring: RecurringPayment; transaction: Transaction }>
    >(`/recurring/${id}/record-payment`, payload);
    return res.data.data;
  },
  async history(id: string) {
    const res = await apiClient.get<ApiEnvelope<Transaction[]>>(
      `/recurring/${id}/history`
    );
    return res.data.data;
  },
  async remove(id: string) {
    await apiClient.delete(`/recurring/${id}`);
  }
};

export const analyticsApi = {
  async getDashboard(month?: number, year?: number) {
    const res = await apiClient.get<ApiEnvelope<DashboardSummary>>(
      '/analytics/dashboard',
      { params: { month, year } }
    );
    return res.data.data;
  },
  async getReports(
    period: 'weekly' | 'monthly' | 'yearly',
    month?: number,
    year?: number
  ) {
    const res = await apiClient.get<ApiEnvelope<AnalyticsReport>>(
      '/analytics/reports',
      { params: { period, month, year } }
    );
    return res.data.data;
  },
  async getForecast() {
    const res = await apiClient.get<ApiEnvelope<CashflowForecast>>('/forecast/cashflow');
    return res.data.data;
  }
};

export const importExportApi = {
  async previewCsv(file: File) {
    const formData = new FormData();
    formData.append('file', file);
    const res = await apiClient.post<ApiEnvelope<CsvPreviewResponse>>(
      '/import-export/csv/preview',
      formData,
      { headers: { 'Content-Type': 'multipart/form-data' } }
    );
    return res.data.data;
  },
  async commitCsv(
    rows: Array<{
      date: string;
      type: TransactionType;
      amount: string;
      categoryName: string;
      title: string;
      description: string;
      paymentMethod: PaymentMethod;
    }>,
    skipDuplicates = true
  ) {
    const res = await apiClient.post<
      ApiEnvelope<{
        importBatchId: string;
        importedCount: number;
        skippedDuplicates: number;
      }>
    >('/import-export/csv/commit', { rows, skipDuplicates });
    return res.data.data;
  },
  async downloadTransactionsCsv(params?: {
    startDate?: string;
    endDate?: string;
    type?: TransactionType | '';
  }) {
    const cleaned = params
      ? Object.fromEntries(
          Object.entries(params).filter(([, v]) => v !== '' && v !== undefined)
        )
      : undefined;
    const res = await apiClient.get('/import-export/transactions.csv', {
      params: cleaned,
      responseType: 'blob'
    });
    return res.data as Blob;
  },
  async downloadReportCsv(month?: number, year?: number) {
    const res = await apiClient.get('/import-export/report.csv', {
      params: { month, year },
      responseType: 'blob'
    });
    return res.data as Blob;
  }
};

export const notificationApi = {
  async list() {
    const res = await apiClient.get<
      ApiEnvelope<{ items: NotificationItem[]; unreadCount: number }>
    >('/notifications');
    return res.data.data;
  },
  async markRead(id: string) {
    const res = await apiClient.patch<ApiEnvelope<NotificationItem>>(
      `/notifications/${id}/read`
    );
    return res.data.data;
  },
  async markAllRead() {
    await apiClient.patch('/notifications/read-all');
  }
};
