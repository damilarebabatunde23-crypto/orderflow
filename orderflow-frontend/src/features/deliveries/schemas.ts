import { z } from "zod";
import type { DeliveryProviderType, DeliveryStatusCode } from "@/types/api";

export const DELIVERY_STATUS_META: Record<
  DeliveryStatusCode,
  { label: string; variant: "default" | "navy" | "success" | "warning" | "danger" }
> = {
  PENDING_ASSIGNMENT: { label: "Pending Rider", variant: "warning" },
  ASSIGNED: { label: "Rider Assigned", variant: "default" },
  PICKED_UP: { label: "Picked Up", variant: "navy" },
  IN_TRANSIT: { label: "Out for Delivery", variant: "navy" },
  DELIVERED: { label: "Delivered", variant: "success" },
  FAILED: { label: "Failed Attempt", variant: "danger" },
  RETURNED: { label: "Returned to Store", variant: "danger" },
  CANCELLED: { label: "Cancelled", variant: "danger" },
};

export const DELIVERY_PROVIDER_OPTIONS: { value: DeliveryProviderType; label: string }[] = [
  { value: "INTERNAL_RIDER", label: "In-House Dispatch Rider" },
  { value: "THIRD_PARTY_RIDER", label: "Independent Dispatch Rider" },
  { value: "GIG_LOGISTICS", label: "GIG Logistics" },
  { value: "KWIK", label: "Kwik Delivery" },
  { value: "GOKADA", label: "Gokada" },
  { value: "DHL", label: "DHL Express" },
  { value: "OTHER_COURIER", label: "Other Courier / Park Waybill" },
  { value: "STORE_PICKUP", label: "Customer Store Pickup" },
];

export const DELIVERY_PROVIDER_LABELS: Record<string, string> = Object.fromEntries(
  DELIVERY_PROVIDER_OPTIONS.map((p) => [p.value, p.label])
);

export const createDeliverySchema = z.object({
  order: z.string().min(1, "Select an order"),
  provider_type: z
    .enum([
      "INTERNAL_RIDER",
      "THIRD_PARTY_RIDER",
      "GIG_LOGISTICS",
      "DHL",
      "KWIK",
      "GOKADA",
      "OTHER_COURIER",
      "STORE_PICKUP",
    ])
    .default("INTERNAL_RIDER"),
  assigned_rider: z.string().optional().default(""),
  rider_name: z.string().max(160).optional().default(""),
  rider_phone: z.string().max(40).optional().default(""),
  rider_vehicle: z.string().max(100).optional().default(""),
  external_provider_ref: z.string().max(120).optional().default(""),
  delivery_charge: z.coerce.number().min(0, "Delivery charge cannot be negative").default(0),
  rider_payout_cost: z.coerce.number().min(0, "Rider payout cost cannot be negative").default(0),
  delivery_address: z.string().optional().default(""),
  state: z.string().max(80).optional().default(""),
  city: z.string().max(80).optional().default(""),
  delivery_instructions: z.string().optional().default(""),
  estimated_delivery_date: z.string().optional().default(""),
});

export type CreateDeliveryFormValues = z.infer<typeof createDeliverySchema>;

export const failureReasonSchema = z.object({
  failure_reason: z
    .string()
    .trim()
    .min(3, "Enter a clear reason for the failed delivery attempt")
    .max(240),
});

export const deliveryProofMetaSchema = z.object({
  recipient_received_by: z.string().trim().max(160).optional().default(""),
  note: z.string().trim().max(300).optional().default(""),
  mark_delivered: z.boolean().default(true),
});
