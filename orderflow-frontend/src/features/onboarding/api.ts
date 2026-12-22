import { apiClient } from "@/lib/apiClient";
import type { BusinessDetail, SlugCheckResponse } from "@/types/api";
import type { WorkspaceProfileFormValues } from "./schemas";

export async function fetchCurrentBusiness(): Promise<BusinessDetail> {
  const { data } = await apiClient.get<BusinessDetail>("/businesses/current/");
  return data;
}

export async function checkSlugAvailability(slug: string): Promise<SlugCheckResponse> {
  const { data } = await apiClient.get<SlugCheckResponse>("/businesses/check-slug/", {
    params: { slug },
  });
  return data;
}

function buildWorkspaceFormData(
  values: WorkspaceProfileFormValues,
  logoFile?: File | null
): FormData {
  const fd = new FormData();
  fd.append("name", values.name);
  fd.append("slug", values.slug);
  fd.append("category", values.category);
  fd.append("description", values.description || "");
  fd.append("phone", values.phone);
  fd.append("email", values.email);
  fd.append("address", values.address);
  fd.append("state", values.state);
  fd.append("city", values.city);
  fd.append("currency", values.currency);
  fd.append("timezone", values.timezone);
  fd.append("tax_rate", String(values.tax_rate ?? 0));
  fd.append("whatsapp_number", values.whatsapp_number || "");
  fd.append("instagram_handle", values.instagram_handle || "");
  fd.append(
    "social_links",
    JSON.stringify({
      tiktok: values.tiktok || "",
      facebook: values.facebook || "",
      twitter: values.twitter || "",
      website: values.website || "",
    })
  );
  fd.append(
    "delivery_preferences",
    JSON.stringify({
      offers_pickup: Boolean(values.offers_pickup),
      pickup_address: values.pickup_address || "",
      offers_nationwide_delivery: Boolean(values.offers_nationwide_delivery),
      default_within_city_fee: Number(values.default_within_city_fee || 0),
      default_interstate_fee: Number(values.default_interstate_fee || 0),
      free_delivery_threshold: Number(values.free_delivery_threshold || 0),
      estimated_delivery_window: values.estimated_delivery_window || "1-3 business days",
    })
  );
  if (logoFile) {
    fd.append("logo", logoFile);
  }
  return fd;
}

export async function completeOnboardingRequest(
  values: WorkspaceProfileFormValues,
  logoFile?: File | null
): Promise<BusinessDetail> {
  const fd = buildWorkspaceFormData(values, logoFile);
  const { data } = await apiClient.post<BusinessDetail>("/businesses/complete-onboarding/", fd, {
    headers: { "Content-Type": "multipart/form-data" },
  });
  return data;
}

export async function updateBusinessProfileRequest(
  values: WorkspaceProfileFormValues,
  logoFile?: File | null
): Promise<BusinessDetail> {
  const fd = buildWorkspaceFormData(values, logoFile);
  const { data } = await apiClient.patch<BusinessDetail>("/businesses/current/", fd, {
    headers: { "Content-Type": "multipart/form-data" },
  });
  return data;
}
