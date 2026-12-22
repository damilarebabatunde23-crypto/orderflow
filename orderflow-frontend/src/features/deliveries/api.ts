import { apiClient } from "@/lib/apiClient";
import type {
  DeliveryItem,
  DeliveryProofItem,
  DeliveryProviderType,
  DeliveryRiderOption,
  DeliveryStatusCode,
  DeliverySummary,
  PaginatedResponse,
} from "@/types/api";
import type { CreateDeliveryFormValues } from "./schemas";

function unwrapList<T>(data: PaginatedResponse<T> | T[]): T[] {
  return Array.isArray(data) ? data : data.results;
}

export interface DeliveryQueryParams {
  search?: string;
  status?: DeliveryStatusCode | "";
  provider_type?: DeliveryProviderType | "";
  state?: string;
}

export async function fetchDeliveries(params: DeliveryQueryParams = {}): Promise<DeliveryItem[]> {
  const clean: Record<string, string> = {};
  if (params.search) clean.search = params.search;
  if (params.status) clean.status = params.status;
  if (params.provider_type) clean.provider_type = params.provider_type;
  if (params.state) clean.state = params.state;

  const { data } = await apiClient.get<PaginatedResponse<DeliveryItem> | DeliveryItem[]>(
    "/deliveries/",
    { params: clean }
  );
  return unwrapList(data);
}

export async function fetchDeliverySummary(): Promise<DeliverySummary> {
  const { data } = await apiClient.get<DeliverySummary>("/deliveries/summary/");
  return data;
}

export async function fetchDeliveryRiders(): Promise<DeliveryRiderOption[]> {
  const { data } = await apiClient.get<DeliveryRiderOption[]>("/deliveries/riders/");
  return data;
}

export async function createDeliveryRequest(
  values: CreateDeliveryFormValues
): Promise<DeliveryItem> {
  const payload = {
    order: values.order,
    provider_type: values.provider_type,
    assigned_rider: values.assigned_rider || null,
    rider_name: values.rider_name || "",
    rider_phone: values.rider_phone || "",
    rider_vehicle: values.rider_vehicle || "",
    external_provider_ref: values.external_provider_ref || "",
    delivery_charge: Number(values.delivery_charge || 0).toFixed(2),
    rider_payout_cost: Number(values.rider_payout_cost || 0).toFixed(2),
    delivery_address: values.delivery_address || "",
    state: values.state || "",
    city: values.city || "",
    delivery_instructions: values.delivery_instructions || "",
    estimated_delivery_date: values.estimated_delivery_date || null,
    sync_order_delivery_fee: true,
  };
  const { data } = await apiClient.post<DeliveryItem>("/deliveries/", payload);
  return data;
}

export async function assignDeliveryRiderRequest(
  deliveryId: string,
  payload: {
    assigned_rider?: string | null;
    rider_name?: string;
    rider_phone?: string;
    rider_vehicle?: string;
    provider_type?: DeliveryProviderType;
    external_provider_ref?: string;
    rider_payout_cost?: number;
    estimated_delivery_date?: string | null;
  }
): Promise<DeliveryItem> {
  const { data } = await apiClient.patch<DeliveryItem>(
    `/deliveries/${deliveryId}/assign-rider/`,
    payload
  );
  return data;
}

export async function updateDeliveryStatusRequest(
  deliveryId: string,
  status: DeliveryStatusCode,
  note = ""
): Promise<DeliveryItem> {
  const { data } = await apiClient.patch<DeliveryItem>(
    `/deliveries/${deliveryId}/update-status/`,
    { status, note }
  );
  return data;
}

export async function recordDeliveryFailureRequest(
  deliveryId: string,
  failureReason: string
): Promise<DeliveryItem> {
  const { data } = await apiClient.post<DeliveryItem>(
    `/deliveries/${deliveryId}/record-failure/`,
    { failure_reason: failureReason }
  );
  return data;
}

export async function uploadDeliveryProofRequest(
  deliveryId: string,
  file: File,
  recipientReceivedBy: string,
  note: string,
  markDelivered: boolean
): Promise<DeliveryProofItem> {
  const fd = new FormData();
  fd.append("image", file);
  fd.append("recipient_received_by", recipientReceivedBy);
  fd.append("note", note);
  fd.append("mark_delivered", markDelivered ? "true" : "false");
  const { data } = await apiClient.post<DeliveryProofItem>(
    `/deliveries/${deliveryId}/upload-proof/`,
    fd,
    { headers: { "Content-Type": "multipart/form-data" } }
  );
  return data;
}

export async function deleteDeliveryProofRequest(
  deliveryId: string,
  proofId: string
): Promise<void> {
  await apiClient.delete(`/deliveries/${deliveryId}/proofs/${proofId}/`);
}
