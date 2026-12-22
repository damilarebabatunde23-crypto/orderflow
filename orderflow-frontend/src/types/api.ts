export type WorkspaceRole =
  | "OWNER"
  | "MANAGER"
  | "SALES"
  | "INVENTORY"
  | "DELIVERY"
  | "STAFF";

export type UserSystemRole =
  | "PLATFORM_ADMIN"
  | "BUSINESS_OWNER"
  | "BUSINESS_MANAGER"
  | "SALES_STAFF"
  | "INVENTORY_STAFF"
  | "DELIVERY_STAFF"
  | "BUSINESS_STAFF"
  | "CUSTOMER";

export type PermissionCode =
  | "settings.manage"
  | "subscriptions.manage"
  | "employees.manage"
  | "products.view"
  | "products.manage"
  | "inventory.adjust"
  | "orders.view"
  | "orders.create"
  | "orders.manage"
  | "customers.view"
  | "customers.manage"
  | "payments.view"
  | "payments.confirm"
  | "deliveries.view"
  | "deliveries.assign"
  | "deliveries.update"
  | "expenses.manage"
  | "reports.view"
  | "support.create";

export interface BusinessSummary {
  id: string;
  name: string;
  slug: string;
  role: WorkspaceRole;
  currency: string;
  timezone: string;
  onboarding_completed: boolean;
  permissions: PermissionCode[];
}

export interface SocialLinks {
  tiktok?: string;
  facebook?: string;
  twitter?: string;
  website?: string;
}

export interface DeliveryPreferences {
  offers_pickup?: boolean;
  pickup_address?: string;
  offers_nationwide_delivery?: boolean;
  default_within_city_fee?: number;
  default_interstate_fee?: number;
  free_delivery_threshold?: number;
  estimated_delivery_window?: string;
}

export interface BusinessDetail {
  id: string;
  owner: string;
  owner_email: string;
  name: string;
  slug: string;
  category: string;
  description: string;
  logo: string | null;
  logo_url: string;
  resolved_logo_url: string;
  email: string;
  phone: string;
  whatsapp_number: string;
  instagram_handle: string;
  social_links: SocialLinks;
  address: string;
  state: string;
  city: string;
  currency: string;
  timezone: string;
  delivery_preferences: DeliveryPreferences;
  tax_rate: string | number;
  onboarding_completed: boolean;
  is_active: boolean;
  is_suspended: boolean;
  staff_count: number;
  order_count: number;
  product_count: number;
  subscription_plan: string;
  subscription_status: string;
  created_at: string;
  updated_at: string;
}

export interface SlugCheckResponse {
  slug: string;
  available: boolean;
  suggestion: string;
  storefront_path: string;
}

export interface BusinessMember {
  id: string;
  business: string;
  user: string;
  user_email: string;
  user_name: string;
  user_phone: string;
  role: WorkspaceRole;
  permissions: PermissionCode[];
  is_active: boolean;
  created_at: string;
}

export interface User {
  id: string;
  email: string;
  username: string;
  first_name: string;
  last_name: string;
  full_name: string;
  role: UserSystemRole;
  is_platform_admin: boolean;
  phone: string;
  avatar_url: string;
  is_active: boolean;
  is_verified: boolean;
  businesses: BusinessSummary[];
  created_at: string;
}

export interface AuthResponse {
  access: string;
  refresh: string;
  user: User;
}

export interface ApiErrorEnvelope {
  detail?: string;
  error?: {
    code: string;
    message: string;
    status: number;
    fields?: Record<string, string[]>;
  };
}

export interface AuditLogEntry {
  id: string;
  actor: string | null;
  actor_email: string;
  business: string | null;
  business_name?: string;
  action: string;
  object_type: string;
  object_id: string;
  ip_address: string | null;
  metadata: Record<string, unknown>;
  created_at: string;
}

export interface PaginatedResponse<T> {
  count: number;
  next: string | null;
  previous: string | null;
  results: T[];
}

export interface CategoryItem {
  id: string;
  business: string;
  parent: string | null;
  parent_name?: string;
  name: string;
  slug: string;
  description: string;
  is_active: boolean;
  sort_order: number;
  product_count: number;
  created_at: string;
}

export interface ProductImageItem {
  id: string;
  image: string | null;
  image_url: string;
  url: string;
  alt_text: string;
  is_primary: boolean;
  sort_order: number;
}

export interface ProductVariationItem {
  id?: string;
  name: string;
  option_value: string;
  sku?: string;
  price_adjustment: string | number;
  cost_price?: string | number | null;
  effective_cost?: string;
  final_price?: string;
  stock_quantity: number;
  is_active?: boolean;
}

export type ProductStatus = "ACTIVE" | "DRAFT" | "ARCHIVED";
export type DiscountType = "NONE" | "PERCENTAGE" | "FIXED";

export interface ProductItem {
  id: string;
  business: string;
  category: string | null;
  category_name?: string;
  name: string;
  slug: string;
  sku: string;
  description: string;
  base_price: string;
  cost_price: string;
  discount_type: DiscountType;
  discount_value: string;
  effective_price: string;
  unit_profit: string;
  profit_margin_pct: string;
  stock_quantity: number;
  low_stock_threshold: number;
  is_low_stock: boolean;
  is_out_of_stock: boolean;
  primary_image_url: string;
  status: ProductStatus;
  is_active: boolean;
  is_featured: boolean;
  images: ProductImageItem[];
  variations: ProductVariationItem[];
  share_url: string;
  whatsapp_share_url: string;
  created_at: string;
  updated_at: string;
}

export type StockMovementReason =
  | "INITIAL"
  | "RESTOCK"
  | "SALE"
  | "RETURN"
  | "CANCEL"
  | "DAMAGE"
  | "ADJUSTMENT";

export interface StockMovementItem {
  id: string;
  business: string;
  product: string;
  product_name: string;
  product_sku: string;
  variation: string | null;
  variation_label: string;
  delta: number;
  previous_quantity: number;
  new_quantity: number;
  reason: StockMovementReason;
  reference: string;
  note: string;
  actor: string | null;
  actor_email: string;
  created_at: string;
}

export interface InventorySummary {
  currency: string;
  total_skus: number;
  active_skus: number;
  low_stock_count: number;
  out_of_stock_count: number;
  inventory_cost_value: number;
  inventory_retail_value: number;
  projected_gross_profit: number;
}

export interface PublicProductVariation {
  id: string;
  name: string;
  option_value: string;
  sku: string;
  price_adjustment: string;
  final_price: string;
  stock_quantity: number;
  is_active: boolean;
}

export interface PublicProductItem {
  id: string;
  category: string | null;
  category_name?: string;
  name: string;
  slug: string;
  sku: string;
  description: string;
  base_price: string;
  discount_type: DiscountType;
  discount_value: string;
  effective_price: string;
  stock_quantity: number;
  is_out_of_stock: boolean;
  primary_image_url: string;
  is_featured: boolean;
  images: ProductImageItem[];
  variations: PublicProductVariation[];
  share_url: string;
  whatsapp_share_url: string;
}

export interface StorefrontConfigData {
  id: string;
  business: string;
  business_name: string;
  business_slug: string;
  business_category: string;
  business_description: string;
  business_logo_url: string;
  business_phone: string;
  business_address: string;
  business_state: string;
  business_city: string;
  social_links: SocialLinks;
  delivery_preferences: Required<DeliveryPreferences>;
  currency: string;
  tax_rate: string;
  whatsapp_number: string;
  instagram_handle: string;
  tagline: string;
  banner_image_url: string;
  accent_color: string;
  welcome_message: string;
  show_out_of_stock: boolean;
  enable_whatsapp_checkout: boolean;
  enable_online_checkout: boolean;
  delivery_fee_flat: string;
  free_delivery_threshold: string;
  is_published: boolean;
  public_url: string;
  updated_at: string;
}

export interface PublicStorePayload {
  storefront: StorefrontConfigData;
  categories: CategoryItem[];
  products: PublicProductItem[];
}

export interface CartLineItem {
  key: string;
  productId: string;
  variationId: string | null;
  name: string;
  variationLabel: string;
  unitPrice: number;
  maxStock: number;
  imageUrl: string;
  quantity: number;
}

export interface OrderLineSummary {
  id: string;
  product: string | null;
  variation: string | null;
  product_name: string;
  variation_name: string;
  unit_price: string;
  quantity: number;
  line_total: string;
}

export interface PublicTrackedOrder {
  order_number: string;
  business_name: string;
  business_slug: string;
  business_whatsapp: string;
  currency: string;
  customer_first_name: string;
  channel: string;
  status: string;
  payment_status: string;
  promo_code: string;
  subtotal: string;
  discount_total: string;
  tax_amount: string;
  delivery_fee: string;
  total_amount: string;
  amount_paid: string;
  balance_due: string;
  delivery_method: string;
  courier_name: string;
  tracking_number: string;
  estimated_delivery_date: string | null;
  delivery_info?: PublicDeliveryInfo | null;
  items: OrderLineSummary[];
  created_at: string;
  updated_at: string;
}

export interface CompletedCheckoutOrder extends PublicTrackedOrder {
  id: string;
  tracking_url: string;
  whatsapp_confirmation_link: string;
}

export type OrderChannel =
  | "WHATSAPP"
  | "INSTAGRAM"
  | "STOREFRONT"
  | "FACEBOOK"
  | "TIKTOK"
  | "MANUAL"
  | "OTHER";

export type OrderStatusCode =
  | "NEW_ORDER"
  | "AWAITING_CONFIRMATION"
  | "PENDING"
  | "CONFIRMED"
  | "PROCESSING"
  | "READY_FOR_DISPATCH"
  | "OUT_FOR_DELIVERY"
  | "SHIPPED"
  | "DELIVERED"
  | "COMPLETED"
  | "ON_HOLD"
  | "CANCELLED"
  | "RETURNED"
  | "REFUNDED";

export type OrderPaymentStatus = "UNPAID" | "PARTIAL" | "PAID" | "REFUNDED";

export interface VendorOrderItem extends OrderLineSummary {
  unit_cost: string;
}

export interface OrderStatusHistoryItem {
  id: string;
  from_status: string;
  to_status: string;
  changed_by_email: string;
  note: string;
  created_at: string;
}

export interface OrderDetail {
  id: string;
  business: string;
  currency: string;
  customer: string;
  customer_name: string;
  customer_phone: string;
  customer_whatsapp: string;
  customer_email: string;
  order_number: string;
  channel: OrderChannel;
  status: OrderStatusCode;
  payment_status: OrderPaymentStatus;
  promo_code: string;
  subtotal: string;
  discount_total: string;
  tax_amount: string;
  delivery_fee: string;
  total_amount: string;
  amount_paid: string;
  balance_due: string;
  delivery_address: string;
  delivery_method: string;
  delivery_notes: string;
  courier_name: string;
  tracking_number: string;
  estimated_delivery_date: string | null;
  tracking_url: string;
  notes: string;
  created_by: string | null;
  created_by_email: string;
  assigned_to: string | null;
  assigned_to_email: string;
  assigned_to_name: string;
  stock_restored: boolean;
  delivery_id?: string | null;
  delivery_status?: string | null;
  items: VendorOrderItem[];
  status_history: OrderStatusHistoryItem[];
  whatsapp_confirmation_message: string;
  whatsapp_confirmation_link: string;
  whatsapp_payment_reminder_message: string;
  whatsapp_payment_reminder_link: string;
  created_at: string;
  updated_at: string;
}

export interface PromoCodeItem {
  id: string;
  business: string;
  code: string;
  description: string;
  discount_type: "PERCENTAGE" | "FIXED";
  discount_value: string;
  min_order_amount: string;
  max_uses: number | null;
  uses_count: number;
  expires_at: string | null;
  is_active: boolean;
  created_at: string;
}

export type CustomerSegment = "NEW" | "REGULAR" | "VIP" | "WHOLESALE" | "AT_RISK";

export interface CustomerNoteItem {
  id: string;
  customer: string;
  author: string | null;
  author_email: string;
  author_name: string;
  body: string;
  created_at: string;
}

export interface CustomerItem {
  id: string;
  business: string;
  full_name: string;
  email: string;
  phone: string;
  whatsapp_number: string;
  instagram_handle: string;
  state: string;
  city: string;
  shipping_address: string;
  segment: CustomerSegment;
  whatsapp_opt_in: boolean;
  marketing_opt_in: boolean;
  notes: string;
  total_orders: number;
  total_spent: string;
  outstanding_balance: string;
  last_order_date: string | null;
  purchase_frequency_label: string;
  is_repeat_customer: boolean;
  customer_notes: CustomerNoteItem[];
  created_at: string;
  updated_at: string;
}

export interface CrmSummary {
  total_customers: number;
  repeat_customers: number;
  vip_customers: number;
  whatsapp_opted_in: number;
  total_outstanding_receivables: string;
  segments: Record<CustomerSegment, number>;
}

export type PaymentMethodCode =
  | "BANK_TRANSFER"
  | "COD"
  | "CASH"
  | "PAYSTACK"
  | "CARD"
  | "FLUTTERWAVE"
  | "STRIPE"
  | "MOBILE_MONEY"
  | "OTHER";

export type PaymentRecordStatus = "PENDING" | "COMPLETED" | "FAILED" | "REFUNDED";

export interface PaymentItem {
  id: string;
  business: string;
  currency: string;
  order: string;
  order_number: string;
  customer_name: string;
  customer_phone: string;
  amount: string;
  gateway_fee: string;
  refunded_amount: string;
  method: PaymentMethodCode;
  status: PaymentRecordStatus;
  gateway_provider: string;
  provider_reference: string;
  sender_name: string;
  bank_name: string;
  is_verified: boolean;
  verified_by: string | null;
  verified_by_email: string;
  verified_at: string | null;
  reconciled: boolean;
  reconciled_at: string | null;
  reconciled_by: string | null;
  reconciled_by_email: string;
  paid_at: string;
  notes: string;
  recorded_by: string | null;
  recorded_by_email: string;
  created_at: string;
}

export interface RefundItem {
  id: string;
  business: string;
  currency: string;
  order: string;
  order_number: string;
  customer_name: string;
  payment: string | null;
  payment_reference: string;
  amount: string;
  reason: string;
  method: PaymentMethodCode;
  status: "PENDING" | "PROCESSED" | "FAILED";
  reference: string;
  notes: string;
  processed_by: string | null;
  processed_by_email: string;
  refunded_at: string;
  created_at: string;
}

export interface PaymentMethodBreakdown {
  method: PaymentMethodCode;
  label: string;
  count: number;
  total_amount: string;
  reconciled_amount: string;
  unreconciled_amount: string;
}

export interface ReconciliationDiscrepancy {
  type: string;
  order_number: string;
  reference?: string;
  detail: string;
}

export interface PaymentReconciliationSummary {
  currency: string;
  gross_collected: string;
  gateway_fees_total: string;
  total_refunded: string;
  net_settled_revenue: string;
  pending_confirmations_count: number;
  pending_confirmations_amount: string;
  reconciled_count: number;
  reconciled_amount: string;
  unreconciled_count: number;
  unreconciled_amount: string;
  outstanding_order_receivables: string;
  by_method: PaymentMethodBreakdown[];
  discrepancies: ReconciliationDiscrepancy[];
}

export type DeliveryStatusCode =
  | "PENDING_ASSIGNMENT"
  | "ASSIGNED"
  | "PICKED_UP"
  | "IN_TRANSIT"
  | "DELIVERED"
  | "FAILED"
  | "RETURNED"
  | "CANCELLED";

export type DeliveryProviderType =
  | "INTERNAL_RIDER"
  | "THIRD_PARTY_RIDER"
  | "GIG_LOGISTICS"
  | "DHL"
  | "KWIK"
  | "GOKADA"
  | "OTHER_COURIER"
  | "STORE_PICKUP";

export interface PublicDeliveryInfo {
  delivery_number: string;
  status: DeliveryStatusCode;
  provider_type: DeliveryProviderType;
  rider_name: string;
  rider_phone: string;
  estimated_delivery_date: string | null;
  delivered_at: string | null;
  failed_at: string | null;
  failure_reason: string;
  proof_confirmed: boolean;
  received_by: string;
}

export interface DeliveryProofItem {
  id: string;
  delivery: string;
  image: string | null;
  url: string;
  recipient_received_by: string;
  note: string;
  uploaded_by: string | null;
  uploaded_by_email: string;
  uploaded_by_name: string;
  created_at: string;
}

export interface DeliveryItem {
  id: string;
  business: string;
  currency: string;
  order: string;
  order_number: string;
  order_status: OrderStatusCode;
  order_payment_status: OrderPaymentStatus;
  order_total_amount: string;
  order_balance_due: string;
  delivery_number: string;
  provider_type: DeliveryProviderType;
  external_provider_ref: string;
  assigned_rider: string | null;
  assigned_rider_email: string;
  rider_name: string;
  rider_phone: string;
  rider_vehicle: string;
  delivery_charge: string;
  rider_payout_cost: string;
  recipient_name: string;
  recipient_phone: string;
  delivery_address: string;
  state: string;
  city: string;
  delivery_instructions: string;
  status: DeliveryStatusCode;
  estimated_delivery_date: string | null;
  dispatched_at: string | null;
  delivered_at: string | null;
  failed_at: string | null;
  failure_reason: string;
  attempts_count: number;
  proofs: DeliveryProofItem[];
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface DeliveryRiderOption {
  user_id: string;
  name: string;
  email: string;
  phone: string;
  role: WorkspaceRole;
}

export interface DeliverySummary {
  currency: string;
  total_deliveries: number;
  pending_assignment: number;
  active_in_transit: number;
  delivered_count: number;
  failed_count: number;
  total_delivery_charges: string;
  total_rider_payout_costs: string;
}

export type ExpenseTypeCode =
  | "DELIVERY"
  | "PACKAGING"
  | "ADVERTISING"
  | "GATEWAY_FEE"
  | "RENT_UTILITIES"
  | "SALARIES"
  | "OTHER";

export interface ExpenseCategoryItem {
  id: string;
  business: string;
  name: string;
  expense_type: ExpenseTypeCode;
  description: string;
  is_default: boolean;
  expense_count: number;
  created_at: string;
}

export interface ExpenseItem {
  id: string;
  business: string;
  currency: string;
  category: string | null;
  category_name: string;
  title: string;
  expense_type: ExpenseTypeCode;
  amount: string;
  expense_date: string;
  vendor_name: string;
  payment_method: string;
  reference: string;
  idempotency_key: string;
  notes: string;
  recorded_by: string | null;
  recorded_by_email: string;
  created_at: string;
  updated_at: string;
}

export interface ExpenseSummary {
  currency: string;
  count: number;
  total_expenses: string;
  by_type: { expense_type: ExpenseTypeCode; label: string; total: string }[];
}

export interface ProfitLossReport {
  currency: string;
  preset?: string;
  date_from: string;
  date_to: string;
  product_sales: number;
  delivery_revenue: number;
  tax_collected: number;
  total_billed_revenue: number;
  cash_received: number;
  refunds_total: number;
  unpaid_receivables: number;
  cogs: number;
  gross_profit: number;
  gross_margin_pct: number;
  expenses: {
    delivery_expenses: number;
    rider_payout_costs: number;
    packaging_costs: number;
    gateway_fees: number;
    advertising_expenses: number;
    other_expenses: number;
    total_expenses: number;
  };
  net_operating_profit: number;
  net_margin_pct: number;
}

export interface DashboardAnalyticsPayload {
  currency: string;
  date_range: { preset: string; date_from: string; date_to: string };
  kpis: {
    today_sales: number;
    total_orders: number;
    total_revenue: number;
    total_collected: number;
    pending_orders: number;
    completed_orders: number;
    cancelled_orders: number;
    outstanding_payments: number;
    total_expenses: number;
    gross_profit: number;
    net_profit: number;
    total_customers: number;
    repeat_customers: number;
    total_products: number;
  };
  profit_summary: ProfitLossReport;
  expense_breakdown: { category: string; amount: number }[];
  delivery_stats: {
    total: number;
    pending: number;
    in_transit: number;
    delivered: number;
    failed: number;
  };
  sales_trend: { date: string; revenue: number; orders: number }[];
  channel_breakdown: { channel: string; orders: number; revenue: number }[];
  best_selling_products: { product_name: string; units_sold: number; revenue: number }[];
  low_stock_products: {
    id: string;
    name: string;
    sku: string;
    stock_quantity: number;
    low_stock_threshold: number;
  }[];
  recent_orders: {
    id: string;
    order_number: string;
    customer_name: string;
    channel: string;
    status: string;
    payment_status: string;
    total_amount: number;
    created_at: string;
  }[];
  recent_customers: {
    id: string;
    full_name: string;
    phone: string;
    segment: string;
    city: string;
    state: string;
    created_at: string;
  }[];
}

export interface ChannelIntegrationItem {
  id: string;
  business: string;
  channel: "WHATSAPP_BUSINESS_API" | "INSTAGRAM_SHOPPING";
  is_enabled: boolean;
  is_authorized: boolean;
  phone_number_id: string;
  waba_id: string;
  business_account_id: string;
  webhook_verify_token: string;
  has_access_token: boolean;
  status: "DISCONNECTED" | "PENDING_APPROVAL" | "CONNECTED" | "ERROR";
  last_synced_at: string | null;
  updated_at: string;
}

export interface MessageLogItem {
  id: string;
  business: string;
  order: string | null;
  order_number: string;
  recipient_phone: string;
  delivery_mode: "WHATSAPP_CLOUD_API" | "MANUAL_SHARE_LINK";
  template_name: string;
  message_body: string;
  external_message_id: string;
  status: string;
  created_at: string;
}

export interface WhatsAppTemplateItem {
  name: string;
  label: string;
  category: string;
  description: string;
}

export interface FollowupAudienceItem {
  id: string;
  full_name: string;
  phone: string;
  whatsapp_number: string;
  email: string;
  segment: CustomerSegment;
  marketing_opt_in: boolean;
}

export interface NotificationItem {
  id: string;
  business: string | null;
  category: "ORDER" | "PAYMENT" | "DELIVERY" | "STOCK" | "MARKETING" | "SYSTEM";
  title: string;
  message: string;
  link_url: string;
  is_read: boolean;
  created_at: string;
}

export interface SubscriptionPlanItem {
  id: string;
  name: string;
  slug: string;
  description: string;
  currency: string;
  price_monthly: string;
  price_annual?: string;
  trial_days: number;
  grace_period_days: number;
  max_products: number;
  max_orders_per_month: number;
  max_staff: number;
  has_whatsapp_api: boolean;
  has_pdf_reports: boolean;
  has_analytics_bi: boolean;
  has_custom_domain: boolean;
  is_active: boolean;
}

export interface BusinessSubscriptionItem {
  id: string;
  business: string;
  business_name: string;
  plan: string;
  plan_detail: SubscriptionPlanItem;
  status: "TRIAL" | "ACTIVE" | "GRACE_PERIOD" | "PAST_DUE" | "EXPIRED" | "CANCELLED";
  current_period_start: string;
  current_period_end: string;
  trial_ends_at: string | null;
  grace_period_ends_at: string | null;
  cancel_at_period_end: boolean;
  is_in_grace_period: boolean;
  days_remaining: number;
  usage?: {
    products_used: number;
    orders_this_month: number;
    staff_used: number;
  };
}

export interface SubscriptionInvoiceItem {
  id: string;
  business: string;
  business_name: string;
  plan_name: string;
  invoice_number: string;
  amount: string;
  currency: string;
  status: "PENDING" | "PAID" | "FAILED" | "VOID";
  payment_reference: string;
  billing_period_start: string;
  billing_period_end: string;
  paid_at: string | null;
  created_at: string;
}
