import { apiClient } from "@/lib/apiClient";
import type {
  CompletedCheckoutOrder,
  PublicStorePayload,
  PublicTrackedOrder,
  StorefrontConfigData,
} from "@/types/api";
import type { GuestCheckoutFormValues, StorefrontSettingsFormValues } from "./schemas";

export interface PublicStoreQuery {
  search?: string;
  category?: string;
  sort?: string;
  in_stock?: boolean;
}

export async function fetchPublicStore(
  slug: string,
  params: PublicStoreQuery = {}
): Promise<PublicStorePayload> {
  const clean: Record<string, string | boolean> = {};
  if (params.search) clean.search = params.search;
  if (params.category) clean.category = params.category;
  if (params.sort) clean.sort = params.sort;
  if (params.in_stock) clean.in_stock = true;
  const { data } = await apiClient.get<PublicStorePayload>(`/public/stores/${slug}/`, {
    params: clean,
  });
  return data;
}

export async function validatePromoCodeRequest(payload: {
  business_slug: string;
  code: string;
  subtotal: string;
}): Promise<{
  valid: boolean;
  code: string;
  discount_type: string;
  discount_value: string;
  discount_amount: string;
}> {
  const { data } = await apiClient.post("/promo-codes/validate/", payload);
  return data;
}

export async function submitGuestCheckoutRequest(
  slug: string,
  values: GuestCheckoutFormValues,
  items: { product: string; variation?: string | null; quantity: number }[],
  promoCode?: string
): Promise<CompletedCheckoutOrder> {
  const { data } = await apiClient.post<CompletedCheckoutOrder>(
    `/public/stores/${slug}/checkout/`,
    {
      ...values,
      promo_code: promoCode || "",
      items,
    }
  );
  return data;
}

export async function lookupCustomerOrdersRequest(
  slug: string,
  contact: string
): Promise<PublicTrackedOrder[]> {
  const { data } = await apiClient.post<PublicTrackedOrder[]>(
    `/public/stores/${slug}/my-orders/`,
    { contact }
  );
  return data;
}

export async function fetchTrackedOrderRequest(
  orderNumber: string
): Promise<PublicTrackedOrder> {
  const { data } = await apiClient.get<PublicTrackedOrder>(
    `/track/${encodeURIComponent(orderNumber.trim())}/`
  );
  return data;
}

export async function initPublicPaystackRequest(orderNumber: string): Promise<{
  reference: string;
  checkout_url: string;
  is_live: boolean;
  message: string;
}> {
  const { data } = await apiClient.post("/payments/public-paystack-init/", {
    order_number: orderNumber,
  });
  return data;
}

export async function verifyPaystackReferenceRequest(reference: string): Promise<{
  verified: boolean;
  reference: string;
}> {
  const { data } = await apiClient.get("/payments/verify-paystack/", {
    params: { reference },
  });
  return data;
}

export async function fetchSellerStorefrontConfig(): Promise<StorefrontConfigData> {
  const { data } = await apiClient.get<StorefrontConfigData>("/storefront/config/");
  return data;
}

export async function updateSellerStorefrontConfig(
  values: StorefrontSettingsFormValues,
  bannerFile?: File | null
): Promise<StorefrontConfigData> {
  const fd = new FormData();
  fd.append("tagline", values.tagline);
  fd.append("welcome_message", values.welcome_message);
  fd.append("accent_color", values.accent_color);
  fd.append("delivery_fee_flat", String(values.delivery_fee_flat));
  fd.append("free_delivery_threshold", String(values.free_delivery_threshold));
  fd.append("show_out_of_stock", String(values.show_out_of_stock));
  fd.append("enable_online_checkout", String(values.enable_online_checkout));
  fd.append("enable_whatsapp_checkout", String(values.enable_whatsapp_checkout));
  fd.append("is_published", String(values.is_published));
  if (bannerFile) {
    fd.append("banner_image", bannerFile);
  }
  const { data } = await apiClient.patch<StorefrontConfigData>("/storefront/config/", fd, {
    headers: { "Content-Type": "multipart/form-data" },
  });
  return data;
}
