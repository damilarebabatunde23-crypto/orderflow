import { apiClient } from "@/lib/apiClient";
import type {
  DashboardAnalyticsPayload,
  ExpenseCategoryItem,
  ExpenseItem,
  ExpenseSummary,
  ExpenseTypeCode,
  PaginatedResponse,
  ProfitLossReport,
} from "@/types/api";
import type { ExpenseFormValues } from "./schemas";

function unwrapList<T>(data: PaginatedResponse<T> | T[]): T[] {
  return Array.isArray(data) ? data : data.results;
}

export async function fetchExpenseCategories(): Promise<ExpenseCategoryItem[]> {
  const { data } = await apiClient.get<
    PaginatedResponse<ExpenseCategoryItem> | ExpenseCategoryItem[]
  >("/expense-categories/");
  return unwrapList(data);
}

export async function fetchExpenses(params?: {
  search?: string;
  expense_type?: ExpenseTypeCode | "";
  date_from?: string;
  date_to?: string;
}): Promise<ExpenseItem[]> {
  const clean: Record<string, string> = {};
  if (params?.search) clean.search = params.search;
  if (params?.expense_type) clean.expense_type = params.expense_type;
  if (params?.date_from) clean.date_from = params.date_from;
  if (params?.date_to) clean.date_to = params.date_to;
  const { data } = await apiClient.get<PaginatedResponse<ExpenseItem> | ExpenseItem[]>(
    "/expenses/",
    { params: clean }
  );
  return unwrapList(data);
}

export async function fetchExpenseSummary(params?: {
  date_from?: string;
  date_to?: string;
}): Promise<ExpenseSummary> {
  const clean: Record<string, string> = {};
  if (params?.date_from) clean.date_from = params.date_from;
  if (params?.date_to) clean.date_to = params.date_to;
  const { data } = await apiClient.get<ExpenseSummary>("/expenses/summary/", { params: clean });
  return data;
}

export async function createExpenseRequest(values: ExpenseFormValues): Promise<ExpenseItem> {
  const payload = {
    title: values.title.trim(),
    expense_type: values.expense_type,
    category: values.category || null,
    amount: Number(values.amount).toFixed(2),
    expense_date: values.expense_date,
    vendor_name: values.vendor_name?.trim() || "",
    payment_method: values.payment_method,
    reference: values.reference?.trim() || "",
    notes: values.notes?.trim() || "",
  };
  const { data } = await apiClient.post<ExpenseItem>("/expenses/", payload, {
    headers: {
      "Idempotency-Key": `exp-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    },
  });
  return data;
}

export async function deleteExpenseRequest(id: string): Promise<void> {
  await apiClient.delete(`/expenses/${id}/`);
}

export interface AnalyticsRangeParams {
  range: string;
  date_from?: string;
  date_to?: string;
}

export async function fetchDashboardAnalytics(
  params: AnalyticsRangeParams
): Promise<DashboardAnalyticsPayload> {
  const clean: Record<string, string> = { range: params.range };
  if (params.range === "custom") {
    if (params.date_from) clean.date_from = params.date_from;
    if (params.date_to) clean.date_to = params.date_to;
  }
  const { data } = await apiClient.get<DashboardAnalyticsPayload>("/analytics/dashboard/", {
    params: clean,
  });
  return data;
}

export async function fetchProfitLossReport(
  params: AnalyticsRangeParams
): Promise<ProfitLossReport> {
  const clean: Record<string, string> = { range: params.range };
  if (params.range === "custom") {
    if (params.date_from) clean.date_from = params.date_from;
    if (params.date_to) clean.date_to = params.date_to;
  }
  const { data } = await apiClient.get<ProfitLossReport>("/analytics/profit-loss/", {
    params: clean,
  });
  return data;
}

export async function downloadAuthenticatedReport(
  format: "csv" | "pdf",
  reportType: string,
  params: AnalyticsRangeParams
): Promise<void> {
  const query: Record<string, string> = { range: params.range };
  if (format === "csv") query.type = reportType;
  if (params.range === "custom") {
    if (params.date_from) query.date_from = params.date_from;
    if (params.date_to) query.date_to = params.date_to;
  }

  const endpoint = format === "csv" ? "/analytics/export/csv/" : "/analytics/export/pdf/";
  const response = await apiClient.get<Blob>(endpoint, {
    params: query,
    responseType: "blob",
  });
  const mime = format === "csv" ? "text/csv;charset=utf-8" : "application/pdf";
  const ext = format === "csv" ? "csv" : "pdf";
  const blob = new Blob([response.data], { type: mime });
  const url = window.URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `orderflow-${reportType}-${params.range}.${ext}`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => window.URL.revokeObjectURL(url), 60_000);
}
