import { apiClient } from "@/lib/apiClient";
import type {
  CrmSummary,
  CustomerItem,
  CustomerNoteItem,
  CustomerSegment,
  OrderDetail,
  PaginatedResponse,
} from "@/types/api";
import type { CustomerFormValues } from "./schemas";

function unwrapList<T>(data: PaginatedResponse<T> | T[]): T[] {
  return Array.isArray(data) ? data : data.results;
}

export interface CustomerQueryParams {
  search?: string;
  segment?: CustomerSegment | "";
  state?: string;
  whatsapp_opt_in?: boolean;
}

export async function fetchCustomers(params: CustomerQueryParams = {}): Promise<CustomerItem[]> {
  const clean: Record<string, string | boolean> = {};
  if (params.search) clean.search = params.search;
  if (params.segment) clean.segment = params.segment;
  if (params.state) clean.state = params.state;
  if (params.whatsapp_opt_in !== undefined) clean.whatsapp_opt_in = params.whatsapp_opt_in;

  const { data } = await apiClient.get<PaginatedResponse<CustomerItem> | CustomerItem[]>(
    "/customers/",
    { params: clean }
  );
  return unwrapList(data);
}

export async function fetchCustomerDetail(id: string): Promise<CustomerItem> {
  const { data } = await apiClient.get<CustomerItem>(`/customers/${id}/`);
  return data;
}

export async function fetchCrmSummary(): Promise<CrmSummary> {
  const { data } = await apiClient.get<CrmSummary>("/customers/crm-summary/");
  return data;
}

export async function createCustomerRequest(values: CustomerFormValues): Promise<CustomerItem> {
  const payload = {
    ...values,
    whatsapp_number: values.whatsapp_number || values.phone,
  };
  const { data } = await apiClient.post<CustomerItem>("/customers/", payload);
  return data;
}

export async function updateCustomerRequest(
  id: string,
  values: Partial<CustomerFormValues>
): Promise<CustomerItem> {
  const { data } = await apiClient.patch<CustomerItem>(`/customers/${id}/`, values);
  return data;
}

export async function deleteCustomerRequest(id: string): Promise<void> {
  await apiClient.delete(`/customers/${id}/`);
}

export async function fetchCustomerOrders(customerId: string): Promise<OrderDetail[]> {
  const { data } = await apiClient.get<OrderDetail[]>(`/customers/${customerId}/orders/`);
  return data;
}

export async function addCustomerNoteRequest(
  customerId: string,
  body: string
): Promise<CustomerNoteItem> {
  const { data } = await apiClient.post<CustomerNoteItem>(`/customers/${customerId}/notes/`, {
    body,
  });
  return data;
}

export async function deleteCustomerNoteRequest(
  customerId: string,
  noteId: string
): Promise<void> {
  await apiClient.delete(`/customers/${customerId}/notes/${noteId}/`);
}
