import { apiClient } from "@/lib/apiClient";
import type {
  OrderChannel,
  OrderDetail,
  OrderPaymentStatus,
  OrderStatusCode,
  PaginatedResponse,
  PromoCodeItem,
} from "@/types/api";
import type { ManualOrderFormValues, PromoCodeFormValues } from "./schemas";

function unwrapList<T>(data: PaginatedResponse<T> | T[]): T[] {
  return Array.isArray(data) ? data : data.results;
}

export interface OrderQueryParams {
  search?: string;
  status?: OrderStatusCode | "";
  payment_status?: OrderPaymentStatus | "";
  channel?: OrderChannel | "";
  customer?: string;
  assigned_to?: string;
}

export async function fetchOrders(params: OrderQueryParams = {}): Promise<OrderDetail[]> {
  const clean: Record<string, string> = {};
  if (params.search) clean.search = params.search;
  if (params.status) clean.status = params.status;
  if (params.payment_status) clean.payment_status = params.payment_status;
  if (params.channel) clean.channel = params.channel;
  if (params.customer) clean.customer = params.customer;
  if (params.assigned_to) clean.assigned_to = params.assigned_to;

  const { data } = await apiClient.get<PaginatedResponse<OrderDetail> | OrderDetail[]>(
    "/orders/",
    { params: clean }
  );
  return unwrapList(data);
}

export async function fetchOrderDetail(id: string): Promise<OrderDetail> {
  const { data } = await apiClient.get<OrderDetail>(`/orders/${id}/`);
  return data;
}

export async function createManualOrderRequest(
  values: ManualOrderFormValues
): Promise<OrderDetail> {
  const payload: Record<string, unknown> = {
    channel: values.channel,
    status: values.status,
    promo_code: values.promo_code?.trim().toUpperCase() || "",
    discount_total: Number(values.discount_total || 0).toFixed(2),
    delivery_fee: Number(values.delivery_fee || 0).toFixed(2),
    delivery_method: values.delivery_method || "Standard Delivery",
    delivery_address: values.delivery_address || "",
    delivery_notes: values.delivery_notes || "",
    notes: values.notes || "",
    assigned_to: values.assigned_to || null,
    items: values.items.map((item) => ({
      ...(item.product ? { product: item.product } : {}),
      ...(item.variation ? { variation: item.variation } : {}),
      product_name: item.product_name || "",
      unit_price: Number(item.unit_price || 0).toFixed(2),
      quantity: Number(item.quantity || 1),
    })),
  };

  if (values.customer_mode === "EXISTING" && values.customer) {
    payload.customer = values.customer;
  } else {
    payload.customer_name = values.customer_name.trim();
    payload.customer_phone = values.customer_phone.trim();
    payload.customer_email = values.customer_email?.trim() || "";
  }

  const { data } = await apiClient.post<OrderDetail>("/orders/", payload);
  return data;
}

export async function updateOrderStatusRequest(
  id: string,
  status: OrderStatusCode,
  note = ""
): Promise<OrderDetail> {
  const { data } = await apiClient.patch<OrderDetail>(`/orders/${id}/update-status/`, {
    status,
    note,
  });
  return data;
}

export async function assignOrderRequest(
  id: string,
  assignedTo: string | null
): Promise<OrderDetail> {
  const { data } = await apiClient.patch<OrderDetail>(`/orders/${id}/assign/`, {
    assigned_to: assignedTo || null,
  });
  return data;
}

export async function updateOrderDeliveryRequest(
  id: string,
  payload: {
    courier_name?: string;
    tracking_number?: string;
    delivery_method?: string;
    delivery_address?: string;
    delivery_notes?: string;
    estimated_delivery_date?: string | null;
    mark_shipped?: boolean;
  }
): Promise<OrderDetail> {
  const { data } = await apiClient.patch<OrderDetail>(`/orders/${id}/update-delivery/`, payload);
  return data;
}

export async function openAuthenticatedOrderPdf(
  orderId: string,
  kind: "receipt" | "packing-slip",
  filename: string
): Promise<void> {
  const response = await apiClient.get<Blob>(`/orders/${orderId}/${kind}/`, {
    responseType: "blob",
  });
  const blob = new Blob([response.data], { type: "application/pdf" });
  const blobUrl = window.URL.createObjectURL(blob);
  const opened = window.open(blobUrl, "_blank", "noopener,noreferrer");
  if (!opened) {
    const link = document.createElement("a");
    link.href = blobUrl;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
  }
  window.setTimeout(() => window.URL.revokeObjectURL(blobUrl), 60_000);
}

export async function fetchPromoCodes(): Promise<PromoCodeItem[]> {
  const { data } = await apiClient.get<PaginatedResponse<PromoCodeItem> | PromoCodeItem[]>(
    "/promo-codes/"
  );
  return unwrapList(data);
}

export async function createPromoCodeRequest(
  values: PromoCodeFormValues
): Promise<PromoCodeItem> {
  const payload = {
    code: values.code.trim().toUpperCase(),
    description: values.description || "",
    discount_type: values.discount_type,
    discount_value: Number(values.discount_value).toFixed(2),
    min_order_amount: Number(values.min_order_amount || 0).toFixed(2),
    max_uses:
      values.max_uses === "" || values.max_uses === null || values.max_uses === undefined
        ? null
        : Number(values.max_uses),
    expires_at: values.expires_at ? new Date(values.expires_at).toISOString() : null,
    is_active: values.is_active,
  };
  const { data } = await apiClient.post<PromoCodeItem>("/promo-codes/", payload);
  return data;
}

export async function togglePromoCodeRequest(
  id: string,
  is_active: boolean
): Promise<PromoCodeItem> {
  const { data } = await apiClient.patch<PromoCodeItem>(`/promo-codes/${id}/`, {
    is_active,
  });
  return data;
}

export async function deletePromoCodeRequest(id: string): Promise<void> {
  await apiClient.delete(`/promo-codes/${id}/`);
}

export async function validatePromoCodeRequest(
  code: string,
  subtotal: number
): Promise<{
  valid: boolean;
  code: string;
  discount_type: string;
  discount_value: string;
  discount_amount: string;
}> {
  const { data } = await apiClient.post("/promo-codes/validate/", {
    code: code.trim().toUpperCase(),
    subtotal: subtotal.toFixed(2),
  });
  return data;
}
