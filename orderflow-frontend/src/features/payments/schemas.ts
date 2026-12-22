import { z } from "zod";
import type { PaymentMethodCode, PaymentRecordStatus } from "@/types/api";

export const PAYMENT_METHOD_OPTIONS: { value: PaymentMethodCode; label: string }[] = [
  { value: "BANK_TRANSFER", label: "Bank Transfer (NIP)" },
  { value: "COD", label: "Cash on Delivery (COD)" },
  { value: "PAYSTACK", label: "Paystack Online" },
  { value: "CARD", label: "POS / Card Terminal" },
  { value: "CASH", label: "Cash In-Store" },
  { value: "MOBILE_MONEY", label: "Mobile Money / USSD" },
  { value: "OTHER", label: "Other" },
];

export const MANUAL_PAYMENT_METHOD_OPTIONS = PAYMENT_METHOD_OPTIONS.filter(
  (m) => m.value !== "PAYSTACK"
);

export const PAYMENT_METHOD_LABELS: Record<string, string> = Object.fromEntries(
  PAYMENT_METHOD_OPTIONS.map((m) => [m.value, m.label])
);

export const PAYMENT_RECORD_STATUS_META: Record<
  PaymentRecordStatus,
  {
    label: string;
    variant: "default" | "navy" | "success" | "warning" | "danger";
  }
> = {
  PENDING: { label: "Pending Confirmation", variant: "warning" },
  COMPLETED: { label: "Verified / Paid", variant: "success" },
  FAILED: { label: "Rejected / Failed", variant: "danger" },
  REFUNDED: { label: "Refunded", variant: "navy" },
};

export const NIGERIAN_BANKS = [
  "Access Bank",
  "First Bank of Nigeria",
  "GTBank (Guaranty Trust Bank)",
  "United Bank for Africa (UBA)",
  "Zenith Bank",
  "Kuda Bank",
  "Moniepoint MFB",
  "OPay",
  "PalmPay",
  "Fidelity Bank",
  "FCMB",
  "Stanbic IBTC",
  "Sterling Bank",
  "Union Bank",
  "Wema Bank (ALAT)",
  "Providus Bank",
  "Polaris Bank",
  "Keystone Bank",
  "Jaiz Bank",
  "Other Bank",
] as const;

export const recordPaymentSchema = z.object({
  order: z.string().min(1, "Select an order"),
  amount: z.coerce.number().positive("Payment amount must be greater than zero"),
  method: z.enum(["BANK_TRANSFER", "COD", "CASH", "CARD", "MOBILE_MONEY", "OTHER"]),
  status: z.enum(["COMPLETED", "PENDING"]).default("COMPLETED"),
  provider_reference: z.string().trim().max(160).optional().default(""),
  sender_name: z.string().trim().max(160).optional().default(""),
  bank_name: z.string().trim().max(120).optional().default(""),
  notes: z.string().trim().max(500).optional().default(""),
});

export type RecordPaymentFormValues = z.infer<typeof recordPaymentSchema>;

export const recordRefundSchema = z.object({
  order: z.string().min(1, "Select an order"),
  payment: z.string().optional().default(""),
  amount: z.coerce.number().positive("Refund amount must be greater than zero"),
  reason: z.string().trim().min(3, "Provide a clear refund reason").max(240),
  method: z
    .enum(["BANK_TRANSFER", "COD", "CASH", "PAYSTACK", "CARD", "MOBILE_MONEY", "OTHER"])
    .default("BANK_TRANSFER"),
  reference: z.string().trim().max(120).optional().default(""),
  notes: z.string().trim().max(500).optional().default(""),
  mark_order_refunded: z.boolean().default(false),
});

export type RecordRefundFormValues = z.infer<typeof recordRefundSchema>;

export const publicBankTransferSchema = z.object({
  sender_name: z.string().trim().min(2, "Enter the account name on your transfer"),
  bank_name: z.string().trim().min(2, "Select or enter your bank"),
  transfer_reference: z.string().trim().max(120).optional().default(""),
  amount: z.coerce.number().positive("Transfer amount must be greater than zero"),
  notes: z.string().trim().max(300).optional().default(""),
});

export type PublicBankTransferFormValues = z.infer<typeof publicBankTransferSchema>;
