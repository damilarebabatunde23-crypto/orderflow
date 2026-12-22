import { apiClient } from "@/lib/apiClient";
import type {
  PaginatedResponse,
  PaymentItem,
  PaymentMethodCode,
  PaymentReconciliationSummary,
  PaymentRecordStatus,
  RefundItem,
} from "@/types/api";
import type {
  PublicBankTransferFormValues,
  RecordPaymentFormValues,
  RecordRefundFormValues,
} from "./schemas";

function unwrapList<T>(data: PaginatedResponse<T> | T[]): T[] {
  return Array.isArray(data) ? data : data.results;
}

export interface PaymentQueryParams {
  search?: string;
  order?: string;
  method?: PaymentMethodCode | "";
  status?: PaymentRecordStatus | "";
  reconciled?: "" | "true" | "false";
}

export async function fetchPayments(params: PaymentQueryParams = {}): Promise<PaymentItem[]> {
  const clean: Record<string, string> = {};
  if (params.search) clean.search = params.search;
  if (params.order) clean.order = params.order;
  if (params.method) clean.method = params.method;
  if (params.status) clean.status = params.status;
  if (params.reconciled) clean.reconciled = params.reconciled;

  const { data } = await apiClient.get<PaginatedResponse<PaymentItem> | PaymentItem[]>(
    "/payments/",
    { params: clean }
  );
  return unwrapList(data);
}

export async function recordPaymentRequest(
  values: RecordPaymentFormValues
): Promise<PaymentItem> {
  const payload = {
    order: values.order,
    amount: Number(values.amount).toFixed(2),
    method: values.method,
    status: values.status,
    provider_reference: values.provider_reference?.trim() || "",
    sender_name: values.sender_name?.trim() || "",
    bank_name: values.bank_name?.trim() || "",
    notes: values.notes?.trim() || "",
  };
  const { data } = await apiClient.post<PaymentItem>("/payments/", payload);
  return data;
}

export async function confirmPaymentRequest(id: string, note = ""): Promise<PaymentItem> {
  const { data } = await apiClient.post<PaymentItem>(`/payments/${id}/confirm/`, { note });
  return data;
}

export async function rejectPaymentRequest(id: string, reason: string): Promise<PaymentItem> {
  const { data } = await apiClient.post<PaymentItem>(`/payments/${id}/reject/`, { reason });
  return data;
}

export async function reconcilePaymentRequest(
  id: string,
  reconciled: boolean
): Promise<PaymentItem> {
  const { data } = await apiClient.post<PaymentItem>(`/payments/${id}/reconcile/`, {
    reconciled,
  });
  return data;
}

export async function bulkReconcilePaymentsRequest(
  paymentIds: string[]
): Promise<{ reconciled_count: number }> {
  const { data } = await apiClient.post<{ reconciled_count: number }>(
    "/payments/bulk-reconcile/",
    { payment_ids: paymentIds }
  );
  return data;
}

export async function fetchPaymentReconciliation(params?: {
  date_from?: string;
  date_to?: string;
}): Promise<PaymentReconciliationSummary> {
  const clean: Record<string, string> = {};
  if (params?.date_from) clean.date_from = params.date_from;
  if (params?.date_to) clean.date_to = params.date_to;
  const { data } = await apiClient.get<PaymentReconciliationSummary>(
    "/payments/reconciliation/",
    { params: clean }
  );
  return data;
}

export async function initializePaystackLinkRequest(
  orderId: string,
  amount?: number
): Promise<{
  payment: PaymentItem;
  checkout_url: string;
  is_live: boolean;
  message: string;
}> {
  const { data } = await apiClient.post("/payments/initialize-gateway/", {
    order: orderId,
    provider: "paystack",
    ...(amount ? { amount: amount.toFixed(2) } : {}),
  });
  return data;
}

export async function submitPublicBankTransferRequest(
  orderNumber: string,
  values: PublicBankTransferFormValues
): Promise<{
  submitted: boolean;
  status: string;
  reference: string;
  detail: string;
}> {
  const { data } = await apiClient.post("/payments/submit-bank-transfer/", {
    order_number: orderNumber,
    sender_name: values.sender_name,
    bank_name: values.bank_name,
    transfer_reference: values.transfer_reference || "",
    amount: Number(values.amount).toFixed(2),
    notes: values.notes || "",
  });
  return data;
}

export async function fetchRefunds(params?: {
  search?: string;
  order?: string;
}): Promise<RefundItem[]> {
  const clean: Record<string, string> = {};
  if (params?.search) clean.search = params.search;
  if (params?.order) clean.order = params.order;
  const { data } = await apiClient.get<PaginatedResponse<RefundItem> | RefundItem[]>(
    "/refunds/",
    { params: clean }
  );
  return unwrapList(data);
}

export async function createRefundRequest(
  values: RecordRefundFormValues
): Promise<RefundItem> {
  const payload = {
    order: values.order,
    ...(values.payment ? { payment: values.payment } : {}),
    amount: Number(values.amount).toFixed(2),
    reason: values.reason.trim(),
    method: values.method,
    reference: values.reference?.trim() || "",
    notes: values.notes?.trim() || "",
    mark_order_refunded: values.mark_order_refunded,
  };
  const { data } = await apiClient.post<RefundItem>("/refunds/", payload);
  return data;
}
