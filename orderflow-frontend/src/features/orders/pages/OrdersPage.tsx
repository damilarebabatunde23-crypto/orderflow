import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useFieldArray, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import {
  CheckCircle2,
  ClipboardCopy,
  Clock,
  CreditCard,
  Eye,
  FileText,
  MessageCircle,
  PackageCheck,
  Plus,
  Printer,
  Search,
  Sparkles,
  Tag,
  Trash2,
  Truck,
  UserCheck,
  Wallet,
  X,
} from "lucide-react";
import { useAuth } from "@/app/AuthContext";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { extractApiError } from "@/lib/apiClient";
import { formatMoney } from "@/lib/utils";
import { fetchProducts } from "@/features/products/api";
import { fetchCustomers } from "@/features/customers/api";
import { fetchEmployees } from "@/features/employees/api";
import {
  confirmPaymentRequest,
  fetchPayments,
  initializePaystackLinkRequest,
  recordPaymentRequest,
} from "@/features/payments/api";
import { PAYMENT_METHOD_LABELS, PAYMENT_RECORD_STATUS_META } from "@/features/payments/schemas";
import type {
  OrderChannel,
  OrderDetail,
  OrderPaymentStatus,
  OrderStatusCode,
} from "@/types/api";
import {
  assignOrderRequest,
  createManualOrderRequest,
  fetchOrderDetail,
  fetchOrders,
  openAuthenticatedOrderPdf,
  updateOrderDeliveryRequest,
  updateOrderStatusRequest,
  validatePromoCodeRequest,
} from "../api";
import {
  ORDER_CHANNEL_OPTIONS,
  ORDER_EXCEPTION_STATUSES,
  ORDER_LIFECYCLE_FLOW,
  ORDER_STATUS_META,
  PAYMENT_STATUS_META,
  manualOrderSchema,
  parseSocialOrderMessage,
  type ManualOrderFormValues,
} from "../schemas";

export function OrdersPage() {
  const { activeBusiness, can } = useAuth();
  const queryClient = useQueryClient();
  const currency = activeBusiness?.currency || "NGN";

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<OrderStatusCode | "">("");
  const [paymentFilter, setPaymentFilter] = useState<OrderPaymentStatus | "">("");
  const [channelFilter, setChannelFilter] = useState<OrderChannel | "">("");

  const [createOpen, setCreateOpen] = useState(false);
  const [dmText, setDmText] = useState("");
  const [promoPreviewDiscount, setPromoPreviewDiscount] = useState<number>(0);

  const [selectedOrderId, setSelectedOrderId] = useState<string | null>(null);
  const [statusNote, setStatusNote] = useState("");
  const [deliveryDraft, setDeliveryDraft] = useState({
    courier_name: "",
    tracking_number: "",
    delivery_method: "",
    estimated_delivery_date: "",
    delivery_address: "",
    delivery_notes: "",
  });

  const canCreate = can("orders.create");
  const canManage = can("orders.manage");
  const canUpdateDelivery = can("deliveries.update") || canManage;
  const canConfirmPayment = can("payments.confirm");
  const canViewPayments = can("payments.view");

  const ordersQuery = useQuery({
    queryKey: ["orders", activeBusiness?.id, search, statusFilter, paymentFilter, channelFilter],
    queryFn: () =>
      fetchOrders({
        search: search.trim() || undefined,
        status: statusFilter,
        payment_status: paymentFilter,
        channel: channelFilter,
      }),
    enabled: Boolean(activeBusiness),
  });

  const productsQuery = useQuery({
    queryKey: ["products-for-orders", activeBusiness?.id],
    queryFn: () => fetchProducts({ status: "ACTIVE" }),
    enabled: Boolean(activeBusiness) && createOpen,
  });

  const customersQuery = useQuery({
    queryKey: ["customers-for-orders", activeBusiness?.id],
    queryFn: () => fetchCustomers(),
    enabled: Boolean(activeBusiness) && createOpen && can("customers.view"),
  });

  const staffQuery = useQuery({
    queryKey: ["employees-for-orders", activeBusiness?.id],
    queryFn: fetchEmployees,
    enabled: Boolean(activeBusiness) && canManage && (createOpen || Boolean(selectedOrderId)),
  });

  const selectedOrderQuery = useQuery({
    queryKey: ["order-detail", selectedOrderId],
    queryFn: () => fetchOrderDetail(selectedOrderId!),
    enabled: Boolean(selectedOrderId),
  });

  const orderPaymentsQuery = useQuery({
    queryKey: ["order-payments", selectedOrderId],
    queryFn: () => fetchPayments({ order: selectedOrderId! }),
    enabled: Boolean(selectedOrderId) && canViewPayments,
  });

  const activeOrder: OrderDetail | null = selectedOrderQuery.data || null;

  const openOrderDrawer = (order: OrderDetail) => {
    setSelectedOrderId(order.id);
    setStatusNote("");
    setDeliveryDraft({
      courier_name: order.courier_name || "",
      tracking_number: order.tracking_number || "",
      delivery_method: order.delivery_method || "Standard Delivery",
      estimated_delivery_date: order.estimated_delivery_date || "",
      delivery_address: order.delivery_address || "",
      delivery_notes: order.delivery_notes || "",
    });
  };

  const form = useForm<ManualOrderFormValues>({
    resolver: zodResolver(manualOrderSchema),
    defaultValues: {
      customer_mode: "NEW",
      customer: "",
      customer_name: "",
      customer_phone: "",
      customer_email: "",
      channel: "WHATSAPP",
      status: "NEW_ORDER",
      assigned_to: "",
      promo_code: "",
      discount_total: 0,
      delivery_fee: 0,
      delivery_method: "Standard Delivery",
      delivery_address: "",
      delivery_notes: "",
      notes: "",
      items: [{ product: "", variation: "", product_name: "", unit_price: 0, quantity: 1 }],
    },
  });

  const { fields, append, remove } = useFieldArray({
    control: form.control,
    name: "items",
  });

  const watchedItems = form.watch("items");
  const watchedDiscount = Number(form.watch("discount_total") || 0);
  const watchedDeliveryFee = Number(form.watch("delivery_fee") || 0);
  const customerMode = form.watch("customer_mode");

  const draftSubtotal = useMemo(() => {
    return watchedItems.reduce(
      (sum, item) => sum + Number(item.unit_price || 0) * Number(item.quantity || 0),
      0
    );
  }, [watchedItems]);

  const draftEstimatedTotal = Math.max(
    0,
    draftSubtotal - watchedDiscount - promoPreviewDiscount + watchedDeliveryFee
  );

  const createMutation = useMutation({
    mutationFn: createManualOrderRequest,
    onSuccess: (created) => {
      toast.success(`Order ${created.order_number} created!`);
      queryClient.invalidateQueries({ queryKey: ["orders"] });
      queryClient.invalidateQueries({ queryKey: ["products"] });
      queryClient.invalidateQueries({ queryKey: ["customers"] });
      setCreateOpen(false);
      setDmText("");
      setPromoPreviewDiscount(0);
      form.reset();
      openOrderDrawer(created);
    },
    onError: (err) => toast.error(extractApiError(err, "Could not create order.")),
  });

  const statusMutation = useMutation({
    mutationFn: ({ id, status, note }: { id: string; status: OrderStatusCode; note: string }) =>
      updateOrderStatusRequest(id, status, note),
    onSuccess: (updated) => {
      toast.success(`Status updated to ${ORDER_STATUS_META[updated.status]?.label || updated.status}`);
      setStatusNote("");
      queryClient.invalidateQueries({ queryKey: ["orders"] });
      queryClient.invalidateQueries({ queryKey: ["order-detail", updated.id] });
      queryClient.invalidateQueries({ queryKey: ["products"] });
    },
    onError: (err) => toast.error(extractApiError(err, "Failed to update status.")),
  });

  const assignMutation = useMutation({
    mutationFn: ({ id, assignedTo }: { id: string; assignedTo: string | null }) =>
      assignOrderRequest(id, assignedTo),
    onSuccess: (updated) => {
      toast.success(
        updated.assigned_to_name
          ? `Assigned to ${updated.assigned_to_name}`
          : "Order unassigned"
      );
      queryClient.invalidateQueries({ queryKey: ["orders"] });
      queryClient.invalidateQueries({ queryKey: ["order-detail", updated.id] });
    },
    onError: (err) => toast.error(extractApiError(err, "Failed to assign order.")),
  });

  const deliveryMutation = useMutation({
    mutationFn: ({
      id,
      markShipped,
    }: {
      id: string;
      markShipped?: boolean;
    }) =>
      updateOrderDeliveryRequest(id, {
        ...deliveryDraft,
        estimated_delivery_date: deliveryDraft.estimated_delivery_date || null,
        mark_shipped: markShipped,
      }),
    onSuccess: (updated) => {
      toast.success("Delivery details saved.");
      queryClient.invalidateQueries({ queryKey: ["orders"] });
      queryClient.invalidateQueries({ queryKey: ["order-detail", updated.id] });
    },
    onError: (err) => toast.error(extractApiError(err, "Could not update delivery info.")),
  });

  const handleParseSocialDm = () => {
    const parsed = parseSocialOrderMessage(dmText);
    if (!parsed.customer_name && !parsed.customer_phone && !parsed.delivery_address) {
      toast.info("Paste a buyer message containing name, phone, or address first.");
      return;
    }
    form.setValue("customer_mode", "NEW");
    if (parsed.customer_name) form.setValue("customer_name", parsed.customer_name);
    if (parsed.customer_phone) form.setValue("customer_phone", parsed.customer_phone);
    if (parsed.delivery_address) form.setValue("delivery_address", parsed.delivery_address);
    if (parsed.notes) form.setValue("notes", parsed.notes);
    toast.success("Buyer details extracted from chat message!");
  };

  const handleApplyPromoPreview = async () => {
    const code = form.getValues("promo_code")?.trim();
    if (!code) {
      setPromoPreviewDiscount(0);
      return;
    }
    try {
      const res = await validatePromoCodeRequest(code, draftSubtotal);
      setPromoPreviewDiscount(Number(res.discount_amount || 0));
      toast.success(`Promo ${res.code} applied (-${formatMoney(res.discount_amount, currency)})`);
    } catch (err) {
      setPromoPreviewDiscount(0);
      toast.error(extractApiError(err, "Invalid or inapplicable promo code."));
    }
  };

  const handleProductSelection = (index: number, productId: string) => {
    form.setValue(`items.${index}.product`, productId);
    form.setValue(`items.${index}.variation`, "");
    const prod = (productsQuery.data || []).find((p) => p.id === productId);
    if (prod) {
      form.setValue(`items.${index}.product_name`, prod.name);
      form.setValue(`items.${index}.unit_price`, Number(prod.effective_price));
    }
  };

  const handleVariationSelection = (index: number, productId: string, variationId: string) => {
    form.setValue(`items.${index}.variation`, variationId);
    const prod = (productsQuery.data || []).find((p) => p.id === productId);
    const variation = prod?.variations.find((v) => v.id === variationId);
    if (prod && variation) {
      form.setValue(
        `items.${index}.unit_price`,
        Number(variation.final_price ?? prod.effective_price)
      );
    } else if (prod) {
      form.setValue(`items.${index}.unit_price`, Number(prod.effective_price));
    }
  };

  const orders = ordersQuery.data || [];

  const kpis = useMemo(() => {
    const activeStatuses = new Set<OrderStatusCode>([
      "NEW_ORDER",
      "AWAITING_CONFIRMATION",
      "PENDING",
      "CONFIRMED",
      "PROCESSING",
      "READY_FOR_DISPATCH",
      "OUT_FOR_DELIVERY",
      "SHIPPED",
      "ON_HOLD",
    ]);
    const completedStatuses = new Set<OrderStatusCode>(["DELIVERED", "COMPLETED"]);

    let inProgress = 0;
    let delivered = 0;
    let unpaidBalance = 0;
    for (const o of orders) {
      if (activeStatuses.has(o.status)) inProgress += 1;
      if (completedStatuses.has(o.status)) delivered += 1;
      unpaidBalance += Number(o.balance_due || 0);
    }
    return {
      total: orders.length,
      inProgress,
      delivered,
      unpaidBalance,
    };
  }, [orders]);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-slate-900 dark:text-white">
            Order Management
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Track WhatsApp, Instagram, and Storefront orders from confirmation to doorstep delivery.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <Button asChild variant="outline">
            <Link to="/dashboard/promos">
              <Tag className="h-4 w-4 text-violet-600" />
              Promo Codes
            </Link>
          </Button>
          {canCreate && (
            <Button onClick={() => setCreateOpen(true)}>
              <Plus className="h-4 w-4" />
              Record Order
            </Button>
          )}
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card>
          <CardContent className="p-5 flex items-center justify-between">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Matching Orders
              </p>
              <p className="text-2xl font-extrabold mt-1">{kpis.total}</p>
            </div>
            <div className="h-10 w-10 rounded-xl bg-violet-50 dark:bg-violet-950/60 text-violet-600 flex items-center justify-center">
              <FileText className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-5 flex items-center justify-between">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Active Pipeline
              </p>
              <p className="text-2xl font-extrabold mt-1 text-amber-600">{kpis.inProgress}</p>
            </div>
            <div className="h-10 w-10 rounded-xl bg-amber-50 dark:bg-amber-950/60 text-amber-600 flex items-center justify-center">
              <Clock className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-5 flex items-center justify-between">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Delivered / Completed
              </p>
              <p className="text-2xl font-extrabold mt-1 text-emerald-600">{kpis.delivered}</p>
            </div>
            <div className="h-10 w-10 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 flex items-center justify-center">
              <PackageCheck className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-5 flex items-center justify-between">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Unpaid Receivables
              </p>
              <p className="text-xl font-extrabold mt-1 text-rose-600">
                {formatMoney(kpis.unpaidBalance, currency)}
              </p>
            </div>
            <div className="h-10 w-10 rounded-xl bg-rose-50 dark:bg-rose-950/60 text-rose-600 flex items-center justify-center">
              <Truck className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Filters */}
      <Card>
        <CardContent className="p-4 grid grid-cols-1 md:grid-cols-4 gap-3">
          <div className="relative">
            <Search className="h-4 w-4 text-slate-400 absolute left-3.5 top-3" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search order #, buyer name, phone..."
              className="pl-9"
            />
          </div>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as OrderStatusCode | "")}
            className="h-10 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 px-3 text-sm"
          >
            <option value="">All Order Statuses</option>
            {Object.entries(ORDER_STATUS_META).map(([code, meta]) => (
              <option key={code} value={code}>
                {meta.label}
              </option>
            ))}
          </select>

          <select
            value={paymentFilter}
            onChange={(e) => setPaymentFilter(e.target.value as OrderPaymentStatus | "")}
            className="h-10 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 px-3 text-sm"
          >
            <option value="">All Payment Statuses</option>
            {Object.entries(PAYMENT_STATUS_META).map(([code, meta]) => (
              <option key={code} value={code}>
                {meta.label}
              </option>
            ))}
          </select>

          <select
            value={channelFilter}
            onChange={(e) => setChannelFilter(e.target.value as OrderChannel | "")}
            className="h-10 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 px-3 text-sm"
          >
            <option value="">All Sales Channels</option>
            {ORDER_CHANNEL_OPTIONS.map((ch) => (
              <option key={ch.value} value={ch.value}>
                {ch.label}
              </option>
            ))}
          </select>
        </CardContent>
      </Card>

      {/* Orders Table */}
      <Card className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-slate-50 dark:bg-slate-950/60 text-xs uppercase text-slate-500 border-b border-slate-200/80 dark:border-slate-800">
              <tr>
                <th className="px-4 py-3.5 font-semibold">Order #</th>
                <th className="px-4 py-3.5 font-semibold">Customer</th>
                <th className="px-4 py-3.5 font-semibold">Channel</th>
                <th className="px-4 py-3.5 font-semibold">Total / Balance</th>
                <th className="px-4 py-3.5 font-semibold">Payment</th>
                <th className="px-4 py-3.5 font-semibold">Status</th>
                <th className="px-4 py-3.5 font-semibold">Assigned</th>
                <th className="px-4 py-3.5 font-semibold text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800">
              {ordersQuery.isLoading ? (
                <tr>
                  <td colSpan={8} className="px-4 py-10 text-center text-slate-500">
                    Loading orders...
                  </td>
                </tr>
              ) : orders.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-12 text-center text-slate-500">
                    No orders match your filters yet. Click{" "}
                    <span className="font-semibold text-violet-600">Record Order</span> or share
                    your storefront link to receive customer orders.
                  </td>
                </tr>
              ) : (
                orders.map((order) => {
                  const stMeta = ORDER_STATUS_META[order.status] || {
                    label: order.status,
                    variant: "default" as const,
                  };
                  const payMeta = PAYMENT_STATUS_META[order.payment_status] || {
                    label: order.payment_status,
                    variant: "default" as const,
                  };
                  return (
                    <tr
                      key={order.id}
                      className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition"
                    >
                      <td className="px-4 py-3.5">
                        <button
                          type="button"
                          onClick={() => openOrderDrawer(order)}
                          className="font-bold text-violet-700 dark:text-violet-300 hover:underline cursor-pointer text-left"
                        >
                          {order.order_number}
                        </button>
                        <p className="text-[11px] text-slate-400">
                          {new Date(order.created_at).toLocaleDateString()} ·{" "}
                          {order.items.length} item{order.items.length === 1 ? "" : "s"}
                        </p>
                      </td>
                      <td className="px-4 py-3.5">
                        <p className="font-semibold text-slate-900 dark:text-slate-100">
                          {order.customer_name}
                        </p>
                        <p className="text-xs text-slate-500">{order.customer_phone}</p>
                      </td>
                      <td className="px-4 py-3.5">
                        <Badge variant="default">{order.channel}</Badge>
                      </td>
                      <td className="px-4 py-3.5">
                        <p className="font-bold">
                          {formatMoney(order.total_amount, order.currency || currency)}
                        </p>
                        {Number(order.balance_due) > 0 && (
                          <p className="text-[11px] font-semibold text-rose-600">
                            Due: {formatMoney(order.balance_due, order.currency || currency)}
                          </p>
                        )}
                      </td>
                      <td className="px-4 py-3.5">
                        <Badge variant={payMeta.variant}>{payMeta.label}</Badge>
                      </td>
                      <td className="px-4 py-3.5">
                        <Badge variant={stMeta.variant}>{stMeta.label}</Badge>
                      </td>
                      <td className="px-4 py-3.5 text-xs text-slate-500">
                        {order.assigned_to_name || "Unassigned"}
                      </td>
                      <td className="px-4 py-3.5 text-right">
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => openOrderDrawer(order)}
                        >
                          <Eye className="h-3.5 w-3.5" />
                          Manage
                        </Button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </Card>

      {/* Create Manual Order Modal */}
      {createOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-3xl w-full max-h-[92vh] overflow-y-auto shadow-2xl">
            <div className="sticky top-0 z-10 bg-white dark:bg-slate-900 px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <div>
                <h2 className="text-lg font-extrabold">Record Social / Manual Order</h2>
                <p className="text-xs text-slate-500">
                  Log orders from WhatsApp, Instagram, TikTok, or walk-in buyers with automatic stock deduction.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form
              onSubmit={form.handleSubmit((vals) => createMutation.mutate(vals))}
              className="p-6 space-y-6"
            >
              {/* Smart WhatsApp / Instagram DM Parser */}
              <div className="rounded-2xl bg-violet-50/70 dark:bg-violet-950/30 border border-violet-200/70 dark:border-violet-800/50 p-4 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs font-bold text-violet-800 dark:text-violet-200">
                    <Sparkles className="h-4 w-4 text-violet-600" />
                    Smart WhatsApp / Instagram DM Paste
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    onClick={handleParseSocialDm}
                  >
                    Extract Buyer Info
                  </Button>
                </div>
                <textarea
                  rows={2}
                  value={dmText}
                  onChange={(e) => setDmText(e.target.value)}
                  placeholder="Paste buyer chat e.g. 'Name: Chioma Okafor | 08098887766 | 14 Admiralty Way, Lekki Phase 1'"
                  className="w-full rounded-xl border border-violet-200 dark:border-violet-800 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
                />
              </div>

              {/* Customer Section */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <Label className="text-sm font-bold">1. Customer Details</Label>
                  <div className="inline-flex rounded-xl border border-slate-200 dark:border-slate-800 p-0.5 text-xs">
                    <button
                      type="button"
                      onClick={() => form.setValue("customer_mode", "NEW")}
                      className={`px-3 py-1 rounded-lg font-semibold cursor-pointer ${
                        customerMode === "NEW"
                          ? "bg-violet-600 text-white"
                          : "text-slate-600 dark:text-slate-300"
                      }`}
                    >
                      Quick / New Buyer
                    </button>
                    <button
                      type="button"
                      onClick={() => form.setValue("customer_mode", "EXISTING")}
                      className={`px-3 py-1 rounded-lg font-semibold cursor-pointer ${
                        customerMode === "EXISTING"
                          ? "bg-violet-600 text-white"
                          : "text-slate-600 dark:text-slate-300"
                      }`}
                    >
                      Existing CRM Customer
                    </button>
                  </div>
                </div>

                {customerMode === "EXISTING" ? (
                  <div>
                    <select
                      {...form.register("customer")}
                      className="h-10 w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 px-3 text-sm"
                    >
                      <option value="">Select customer from CRM...</option>
                      {(customersQuery.data || []).map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.full_name} ({c.phone})
                        </option>
                      ))}
                    </select>
                    {form.formState.errors.customer && (
                      <p className="text-xs text-rose-600 mt-1">
                        {form.formState.errors.customer.message}
                      </p>
                    )}
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <Label>Full Name *</Label>
                      <Input
                        {...form.register("customer_name")}
                        placeholder="e.g. Chioma Okafor"
                        className="mt-1"
                      />
                      {form.formState.errors.customer_name && (
                        <p className="text-xs text-rose-600 mt-1">
                          {form.formState.errors.customer_name.message}
                        </p>
                      )}
                    </div>
                    <div>
                      <Label>Phone / WhatsApp *</Label>
                      <Input
                        {...form.register("customer_phone")}
                        placeholder="+2348012345678"
                        className="mt-1"
                      />
                      {form.formState.errors.customer_phone && (
                        <p className="text-xs text-rose-600 mt-1">
                          {form.formState.errors.customer_phone.message}
                        </p>
                      )}
                    </div>
                    <div>
                      <Label>Email (Optional)</Label>
                      <Input
                        {...form.register("customer_email")}
                        placeholder="buyer@email.com"
                        className="mt-1"
                      />
                    </div>
                  </div>
                )}
              </div>

              {/* Channel, Initial Status & Staff Assignment */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <Label>Sales Channel</Label>
                  <select
                    {...form.register("channel")}
                    className="mt-1 h-10 w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 px-3 text-sm"
                  >
                    {ORDER_CHANNEL_OPTIONS.map((ch) => (
                      <option key={ch.value} value={ch.value}>
                        {ch.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <Label>Initial Lifecycle Stage</Label>
                  <select
                    {...form.register("status")}
                    className="mt-1 h-10 w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 px-3 text-sm"
                  >
                    <option value="NEW_ORDER">New Order</option>
                    <option value="AWAITING_CONFIRMATION">Awaiting Confirmation</option>
                    <option value="CONFIRMED">Confirmed</option>
                    <option value="PROCESSING">Processing</option>
                  </select>
                </div>

                {canManage && (
                  <div>
                    <Label>Assign Sales Staff (Optional)</Label>
                    <select
                      {...form.register("assigned_to")}
                      className="mt-1 h-10 w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 px-3 text-sm"
                    >
                      <option value="">Unassigned (Visible to team)</option>
                      {(staffQuery.data || [])
                        .filter((m) => m.is_active)
                        .map((m) => (
                          <option key={m.user} value={m.user}>
                            {m.user_name || m.user_email} ({m.role})
                          </option>
                        ))}
                    </select>
                  </div>
                )}
              </div>

              {/* Order Items */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <Label className="text-sm font-bold">2. Order Line Items</Label>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() =>
                      append({
                        product: "",
                        variation: "",
                        product_name: "",
                        unit_price: 0,
                        quantity: 1,
                      })
                    }
                  >
                    <Plus className="h-3.5 w-3.5" /> Add Item
                  </Button>
                </div>

                <div className="space-y-2.5">
                  {fields.map((field, idx) => {
                    const selectedProdId = watchedItems[idx]?.product || "";
                    const prodObj = (productsQuery.data || []).find(
                      (p) => p.id === selectedProdId
                    );
                    return (
                      <div
                        key={field.id}
                        className="rounded-xl border border-slate-200 dark:border-slate-800 p-3 grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end"
                      >
                        <div className="sm:col-span-4">
                          <Label>Catalog Product</Label>
                          <select
                            value={selectedProdId}
                            onChange={(e) => handleProductSelection(idx, e.target.value)}
                            className="mt-1 h-9 w-full rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 px-2.5 text-xs"
                          >
                            <option value="">Custom / Unlisted Item</option>
                            {(productsQuery.data || []).map((p) => (
                              <option key={p.id} value={p.id}>
                                {p.name} ({p.stock_quantity} in stock)
                              </option>
                            ))}
                          </select>
                        </div>

                        {prodObj && prodObj.variations.length > 0 ? (
                          <div className="sm:col-span-3">
                            <Label>Variation</Label>
                            <select
                              value={watchedItems[idx]?.variation || ""}
                              onChange={(e) =>
                                handleVariationSelection(idx, selectedProdId, e.target.value)
                              }
                              className="mt-1 h-9 w-full rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 px-2.5 text-xs"
                            >
                              <option value="">Base Product</option>
                              {prodObj.variations.map((v) => (
                                <option key={v.id} value={v.id}>
                                  {v.name}: {v.option_value} ({v.stock_quantity})
                                </option>
                              ))}
                            </select>
                          </div>
                        ) : (
                          <div className="sm:col-span-3">
                            <Label>Item Name</Label>
                            <Input
                              {...form.register(`items.${idx}.product_name`)}
                              placeholder="Item description"
                              className="mt-1 h-9 text-xs"
                            />
                          </div>
                        )}

                        <div className="sm:col-span-2">
                          <Label>Unit Price ({currency})</Label>
                          <Input
                            type="number"
                            step="0.01"
                            {...form.register(`items.${idx}.unit_price`)}
                            className="mt-1 h-9 text-xs"
                          />
                        </div>

                        <div className="sm:col-span-2">
                          <Label>Qty</Label>
                          <Input
                            type="number"
                            min={1}
                            {...form.register(`items.${idx}.quantity`)}
                            className="mt-1 h-9 text-xs"
                          />
                        </div>

                        <div className="sm:col-span-1 flex justify-end">
                          {fields.length > 1 && (
                            <Button
                              type="button"
                              size="icon"
                              variant="ghost"
                              onClick={() => remove(idx)}
                            >
                              <Trash2 className="h-4 w-4 text-rose-500" />
                            </Button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Delivery & Discounts */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <Label>Promo Code</Label>
                  <div className="mt-1 flex gap-1.5">
                    <Input
                      {...form.register("promo_code")}
                      placeholder="e.g. VIP10"
                      className="uppercase"
                    />
                    <Button
                      type="button"
                      variant="outline"
                      onClick={handleApplyPromoPreview}
                    >
                      Apply
                    </Button>
                  </div>
                </div>
                <div>
                  <Label>Extra Manual Discount ({currency})</Label>
                  <Input
                    type="number"
                    step="0.01"
                    {...form.register("discount_total")}
                    className="mt-1"
                  />
                </div>
                <div>
                  <Label>Delivery Fee ({currency})</Label>
                  <Input
                    type="number"
                    step="0.01"
                    {...form.register("delivery_fee")}
                    className="mt-1"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <Label>Delivery Address</Label>
                  <Input
                    {...form.register("delivery_address")}
                    placeholder="Street, Area, City, State"
                    className="mt-1"
                  />
                </div>
                <div>
                  <Label>Order / Buyer Notes</Label>
                  <Input
                    {...form.register("notes")}
                    placeholder="Special instructions, gift wrap, preferred time..."
                    className="mt-1"
                  />
                </div>
              </div>

              {/* Live Order Summary Footer */}
              <div className="rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                <div className="text-xs space-y-0.5 text-slate-600 dark:text-slate-400">
                  <p>
                    Subtotal: <span className="font-bold">{formatMoney(draftSubtotal, currency)}</span>
                    {" · "}Delivery:{" "}
                    <span className="font-bold">{formatMoney(watchedDeliveryFee, currency)}</span>
                    {(watchedDiscount > 0 || promoPreviewDiscount > 0) && (
                      <>
                        {" · "}Discounts:{" "}
                        <span className="font-bold text-emerald-600">
                          -{formatMoney(watchedDiscount + promoPreviewDiscount, currency)}
                        </span>
                      </>
                    )}
                  </p>
                  <p className="text-base font-extrabold text-slate-900 dark:text-white">
                    Estimated Total: {formatMoney(draftEstimatedTotal, currency)}
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setCreateOpen(false)}
                  >
                    Cancel
                  </Button>
                  <Button type="submit" disabled={createMutation.isPending}>
                    {createMutation.isPending ? "Creating Order..." : "Create Order"}
                  </Button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Order Detail & Lifecycle Drawer */}
      {selectedOrderId && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex justify-end">
          <div className="bg-white dark:bg-slate-900 w-full max-w-2xl h-full overflow-y-auto shadow-2xl border-l border-slate-200 dark:border-slate-800 flex flex-col">
            <div className="sticky top-0 z-10 bg-white dark:bg-slate-900 px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="text-lg font-extrabold">
                    {activeOrder?.order_number || "Loading..."}
                  </h2>
                  {activeOrder && (
                    <Badge variant={ORDER_STATUS_META[activeOrder.status]?.variant || "default"}>
                      {ORDER_STATUS_META[activeOrder.status]?.label || activeOrder.status}
                    </Badge>
                  )}
                  {activeOrder?.stock_restored && (
                    <Badge variant="warning">Stock Restored</Badge>
                  )}
                </div>
                {activeOrder && (
                  <p className="text-xs text-slate-500">
                    {activeOrder.customer_name} · {activeOrder.customer_phone} · via{" "}
                    {activeOrder.channel}
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={() => setSelectedOrderId(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {!activeOrder ? (
              <div className="p-8 text-center text-sm text-slate-500">Loading order details...</div>
            ) : (
              <div className="p-6 space-y-6">
                {/* Quick Document & WhatsApp Actions */}
                <div className="flex flex-wrap gap-2">
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() =>
                      openAuthenticatedOrderPdf(
                        activeOrder.id,
                        "receipt",
                        `receipt-${activeOrder.order_number}.pdf`
                      ).catch((err) =>
                        toast.error(extractApiError(err, "Could not generate PDF receipt."))
                      )
                    }
                  >
                    <Printer className="h-3.5 w-3.5" />
                    Order Receipt PDF
                  </Button>

                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() =>
                      openAuthenticatedOrderPdf(
                        activeOrder.id,
                        "packing-slip",
                        `packing-slip-${activeOrder.order_number}.pdf`
                      ).catch((err) =>
                        toast.error(extractApiError(err, "Could not generate packing slip."))
                      )
                    }
                  >
                    <FileText className="h-3.5 w-3.5" />
                    Packing Slip PDF
                  </Button>

                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      navigator.clipboard.writeText(activeOrder.tracking_url);
                      toast.success("Public tracking link copied!");
                    }}
                  >
                    <ClipboardCopy className="h-3.5 w-3.5" />
                    Copy Track Link
                  </Button>

                  <Button asChild size="sm" variant="secondary">
                    <a
                      href={activeOrder.whatsapp_confirmation_link}
                      target="_blank"
                      rel="noreferrer"
                    >
                      <MessageCircle className="h-3.5 w-3.5" />
                      WhatsApp Confirmation
                    </a>
                  </Button>

                  {Number(activeOrder.balance_due) > 0 && (
                    <Button asChild size="sm" variant="secondary">
                      <a
                        href={activeOrder.whatsapp_payment_reminder_link}
                        target="_blank"
                        rel="noreferrer"
                      >
                        <MessageCircle className="h-3.5 w-3.5" />
                        Payment Reminder
                      </a>
                    </Button>
                  )}
                </div>

                {/* Section 9 Lifecycle Stepper & Controls */}
                <div className="rounded-2xl border border-slate-200 dark:border-slate-800 p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <p className="text-xs font-bold uppercase tracking-wider text-slate-500">
                      Order Lifecycle Progression
                    </p>
                    <span className="text-xs text-slate-400">
                      Click any stage to transition
                    </span>
                  </div>

                  <div className="flex flex-wrap gap-1.5">
                    {ORDER_LIFECYCLE_FLOW.map((st, index) => {
                      const isCurrent = activeOrder.status === st;
                      return (
                        <button
                          key={st}
                          type="button"
                          disabled={!canCreate || statusMutation.isPending || isCurrent}
                          onClick={() =>
                            statusMutation.mutate({
                              id: activeOrder.id,
                              status: st,
                              note: statusNote,
                            })
                          }
                          className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition cursor-pointer disabled:cursor-not-allowed ${
                            isCurrent
                              ? "bg-violet-600 text-white border-violet-600 shadow-xs"
                              : "bg-slate-50 dark:bg-slate-950 border-slate-200 dark:border-slate-800 hover:border-violet-400 text-slate-700 dark:text-slate-200"
                          }`}
                        >
                          {index + 1}. {ORDER_STATUS_META[st].label}
                        </button>
                      );
                    })}
                  </div>

                  {canCreate && (
                    <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-2">
                      <Input
                        value={statusNote}
                        onChange={(e) => setStatusNote(e.target.value)}
                        placeholder="Optional transition note (logged in order history)..."
                        className="h-9 text-xs"
                      />
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-[11px] font-semibold text-slate-500 mr-1">
                          Hold / Exceptions:
                        </span>
                        {ORDER_EXCEPTION_STATUSES.map((st) => (
                          <Button
                            key={st}
                            type="button"
                            size="sm"
                            variant={activeOrder.status === st ? "destructive" : "outline"}
                            disabled={statusMutation.isPending || activeOrder.status === st}
                            onClick={() =>
                              statusMutation.mutate({
                                id: activeOrder.id,
                                status: st,
                                note: statusNote,
                              })
                            }
                          >
                            {ORDER_STATUS_META[st].label}
                          </Button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>

                {/* Staff Assignment */}
                {canManage && (
                  <div className="rounded-2xl border border-slate-200 dark:border-slate-800 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5">
                      <UserCheck className="h-4 w-4 text-violet-600" />
                      <div>
                        <p className="text-xs font-bold">Assigned Representative</p>
                        <p className="text-[11px] text-slate-500">
                          Sales staff only view unassigned orders or orders assigned to them.
                        </p>
                      </div>
                    </div>
                    <select
                      value={activeOrder.assigned_to || ""}
                      onChange={(e) =>
                        assignMutation.mutate({
                          id: activeOrder.id,
                          assignedTo: e.target.value || null,
                        })
                      }
                      className="h-9 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 px-3 text-xs font-semibold"
                    >
                      <option value="">Unassigned</option>
                      {(staffQuery.data || [])
                        .filter((m) => m.is_active)
                        .map((m) => (
                          <option key={m.user} value={m.user}>
                            {m.user_name || m.user_email} ({m.role})
                          </option>
                        ))}
                    </select>
                  </div>
                )}

                {/* Line Items & Financial Breakdown */}
                <div className="rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden">
                  <div className="px-4 py-3 bg-slate-50 dark:bg-slate-950 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
                    <p className="text-xs font-bold uppercase tracking-wider text-slate-500">
                      Items & Summary
                    </p>
                    <Badge
                      variant={PAYMENT_STATUS_META[activeOrder.payment_status]?.variant || "default"}
                    >
                      {PAYMENT_STATUS_META[activeOrder.payment_status]?.label ||
                        activeOrder.payment_status}
                    </Badge>
                  </div>
                  <div className="divide-y divide-slate-100 dark:divide-slate-800">
                    {activeOrder.items.map((item) => (
                      <div
                        key={item.id}
                        className="px-4 py-3 flex items-center justify-between text-sm"
                      >
                        <div>
                          <p className="font-semibold">
                            {item.quantity}x {item.product_name}
                          </p>
                          {item.variation_name && (
                            <p className="text-xs text-slate-500">{item.variation_name}</p>
                          )}
                        </div>
                        <div className="text-right">
                          <p className="font-bold">
                            {formatMoney(item.line_total, activeOrder.currency)}
                          </p>
                          <p className="text-[11px] text-slate-400">
                            @ {formatMoney(item.unit_price, activeOrder.currency)}
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                  <div className="p-4 bg-slate-50/70 dark:bg-slate-950/50 border-t border-slate-200 dark:border-slate-800 space-y-1.5 text-xs">
                    <div className="flex justify-between">
                      <span className="text-slate-500">Subtotal</span>
                      <span className="font-semibold">
                        {formatMoney(activeOrder.subtotal, activeOrder.currency)}
                      </span>
                    </div>
                    {Number(activeOrder.discount_total) > 0 && (
                      <div className="flex justify-between text-emerald-600">
                        <span>
                          Discount {activeOrder.promo_code ? `(${activeOrder.promo_code})` : ""}
                        </span>
                        <span className="font-semibold">
                          -{formatMoney(activeOrder.discount_total, activeOrder.currency)}
                        </span>
                      </div>
                    )}
                    {Number(activeOrder.tax_amount) > 0 && (
                      <div className="flex justify-between">
                        <span className="text-slate-500">VAT / Tax</span>
                        <span className="font-semibold">
                          {formatMoney(activeOrder.tax_amount, activeOrder.currency)}
                        </span>
                      </div>
                    )}
                    <div className="flex justify-between">
                      <span className="text-slate-500">Delivery Fee</span>
                      <span className="font-semibold">
                        {formatMoney(activeOrder.delivery_fee, activeOrder.currency)}
                      </span>
                    </div>
                    <div className="flex justify-between text-sm font-extrabold pt-1.5 border-t border-slate-200 dark:border-slate-800">
                      <span>Total Amount</span>
                      <span>{formatMoney(activeOrder.total_amount, activeOrder.currency)}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-500">Amount Paid</span>
                      <span className="font-semibold text-emerald-600">
                        {formatMoney(activeOrder.amount_paid, activeOrder.currency)}
                      </span>
                    </div>
                    <div className="flex justify-between font-bold text-rose-600">
                      <span>Balance Due</span>
                      <span>{formatMoney(activeOrder.balance_due, activeOrder.currency)}</span>
                    </div>
                  </div>
                </div>

                {/* Order Payments & Quick Settlement */}
                {canViewPayments && (
                  <div className="rounded-2xl border border-slate-200 dark:border-slate-800 p-4 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <Wallet className="h-4 w-4 text-violet-600" />
                        <p className="text-xs font-bold uppercase tracking-wider text-slate-500">
                          Payments &amp; Quick Settlement
                        </p>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {canConfirmPayment && Number(activeOrder.balance_due) > 0 && (
                          <>
                            <Button
                              size="sm"
                              onClick={() => {
                                recordPaymentRequest({
                                  order: activeOrder.id,
                                  amount: Number(activeOrder.balance_due),
                                  method: "BANK_TRANSFER",
                                  status: "COMPLETED",
                                  provider_reference: "",
                                  sender_name: activeOrder.customer_name,
                                  bank_name: "",
                                  notes: "Confirmed bank transfer from Order Drawer",
                                })
                                  .then(() => {
                                    toast.success("Bank transfer recorded & order marked Paid!");
                                    queryClient.invalidateQueries({ queryKey: ["orders"] });
                                    queryClient.invalidateQueries({
                                      queryKey: ["order-detail", activeOrder.id],
                                    });
                                    queryClient.invalidateQueries({
                                      queryKey: ["order-payments", activeOrder.id],
                                    });
                                    queryClient.invalidateQueries({ queryKey: ["payments"] });
                                    queryClient.invalidateQueries({
                                      queryKey: ["payment-reconciliation"],
                                    });
                                  })
                                  .catch((err) =>
                                    toast.error(extractApiError(err, "Could not record payment."))
                                  );
                              }}
                            >
                              Mark Bank Transfer Paid
                            </Button>
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => {
                                initializePaystackLinkRequest(activeOrder.id)
                                  .then((res) => {
                                    if (res.checkout_url) {
                                      navigator.clipboard.writeText(res.checkout_url);
                                      toast.success("Paystack payment link copied to clipboard!");
                                    } else {
                                      toast.info(res.message);
                                    }
                                    queryClient.invalidateQueries({
                                      queryKey: ["order-payments", activeOrder.id],
                                    });
                                  })
                                  .catch((err) =>
                                    toast.error(
                                      extractApiError(err, "Could not generate Paystack link.")
                                    )
                                  );
                              }}
                            >
                              <CreditCard className="h-3.5 w-3.5" />
                              Copy Paystack Link
                            </Button>
                          </>
                        )}
                      </div>
                    </div>

                    {(orderPaymentsQuery.data || []).length === 0 ? (
                      <p className="text-xs text-slate-400">
                        No payment transactions logged for this order yet.
                      </p>
                    ) : (
                      <div className="space-y-2">
                        {(orderPaymentsQuery.data || []).map((pay) => {
                          const pMeta =
                            PAYMENT_RECORD_STATUS_META[pay.status] ||
                            PAYMENT_RECORD_STATUS_META.PENDING;
                          return (
                            <div
                              key={pay.id}
                              className="rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200/70 dark:border-slate-800 p-2.5 flex items-center justify-between gap-2 text-xs"
                            >
                              <div>
                                <p className="font-bold">
                                  {formatMoney(pay.amount, activeOrder.currency)} ·{" "}
                                  {PAYMENT_METHOD_LABELS[pay.method] || pay.method}
                                </p>
                                <p className="text-[11px] text-slate-400 font-mono">
                                  {pay.provider_reference}
                                  {pay.bank_name ? ` · ${pay.bank_name}` : ""}
                                  {pay.sender_name ? ` (${pay.sender_name})` : ""}
                                </p>
                              </div>
                              <div className="flex items-center gap-2">
                                <Badge variant={pMeta.variant}>{pMeta.label}</Badge>
                                {canConfirmPayment &&
                                  pay.status === "PENDING" &&
                                  pay.method !== "PAYSTACK" && (
                                    <Button
                                      size="sm"
                                      onClick={() => {
                                        confirmPaymentRequest(pay.id, "Confirmed in Order Drawer")
                                          .then(() => {
                                            toast.success("Bank transfer confirmed!");
                                            queryClient.invalidateQueries({ queryKey: ["orders"] });
                                            queryClient.invalidateQueries({
                                              queryKey: ["order-detail", activeOrder.id],
                                            });
                                            queryClient.invalidateQueries({
                                              queryKey: ["order-payments", activeOrder.id],
                                            });
                                            queryClient.invalidateQueries({
                                              queryKey: ["payments"],
                                            });
                                          })
                                          .catch((err) =>
                                            toast.error(
                                              extractApiError(err, "Confirmation failed.")
                                            )
                                          );
                                      }}
                                    >
                                      Confirm
                                    </Button>
                                  )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}

                {/* Delivery & Dispatch Information */}
                <div className="rounded-2xl border border-slate-200 dark:border-slate-800 p-4 space-y-3">
                  <p className="text-xs font-bold uppercase tracking-wider text-slate-500">
                    Dispatch & Delivery Info
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <Label>Courier / Dispatch Rider</Label>
                      <Input
                        value={deliveryDraft.courier_name}
                        disabled={!canUpdateDelivery}
                        onChange={(e) =>
                          setDeliveryDraft((d) => ({ ...d, courier_name: e.target.value }))
                        }
                        placeholder="e.g. GIG Logistics / Gokada Rider"
                        className="mt-1 h-9 text-xs"
                      />
                    </div>
                    <div>
                      <Label>Tracking Number / Rider Phone</Label>
                      <Input
                        value={deliveryDraft.tracking_number}
                        disabled={!canUpdateDelivery}
                        onChange={(e) =>
                          setDeliveryDraft((d) => ({ ...d, tracking_number: e.target.value }))
                        }
                        placeholder="Waybill or rider phone"
                        className="mt-1 h-9 text-xs"
                      />
                    </div>
                    <div>
                      <Label>Delivery Method</Label>
                      <Input
                        value={deliveryDraft.delivery_method}
                        disabled={!canUpdateDelivery}
                        onChange={(e) =>
                          setDeliveryDraft((d) => ({ ...d, delivery_method: e.target.value }))
                        }
                        className="mt-1 h-9 text-xs"
                      />
                    </div>
                    <div>
                      <Label>Estimated Delivery Date</Label>
                      <Input
                        type="date"
                        value={deliveryDraft.estimated_delivery_date}
                        disabled={!canUpdateDelivery}
                        onChange={(e) =>
                          setDeliveryDraft((d) => ({
                            ...d,
                            estimated_delivery_date: e.target.value,
                          }))
                        }
                        className="mt-1 h-9 text-xs"
                      />
                    </div>
                  </div>
                  <div>
                    <Label>Delivery Address</Label>
                    <Input
                      value={deliveryDraft.delivery_address}
                      disabled={!canUpdateDelivery}
                      onChange={(e) =>
                        setDeliveryDraft((d) => ({ ...d, delivery_address: e.target.value }))
                      }
                      className="mt-1 h-9 text-xs"
                    />
                  </div>
                  {canUpdateDelivery && (
                    <div className="flex justify-end gap-2">
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={deliveryMutation.isPending}
                        onClick={() => deliveryMutation.mutate({ id: activeOrder.id })}
                      >
                        Save Delivery Info
                      </Button>
                    </div>
                  )}
                </div>

                {/* Status Audit Timeline */}
                <div className="rounded-2xl border border-slate-200 dark:border-slate-800 p-4 space-y-3">
                  <p className="text-xs font-bold uppercase tracking-wider text-slate-500">
                    Lifecycle Audit History
                  </p>
                  <div className="space-y-2.5">
                    {activeOrder.status_history.map((h) => (
                      <div
                        key={h.id}
                        className="flex items-start gap-2.5 text-xs border-l-2 border-violet-500 pl-3 py-0.5"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5 text-violet-600 shrink-0 mt-0.5" />
                        <div className="flex-1">
                          <p className="font-bold">
                            {h.from_status
                              ? `${ORDER_STATUS_META[h.from_status as OrderStatusCode]?.label || h.from_status} → `
                              : ""}
                            {ORDER_STATUS_META[h.to_status as OrderStatusCode]?.label ||
                              h.to_status}
                          </p>
                          {h.note && <p className="text-slate-600 dark:text-slate-300">{h.note}</p>}
                          <p className="text-[11px] text-slate-400">
                            {new Date(h.created_at).toLocaleString()}
                            {h.changed_by_email ? ` · by ${h.changed_by_email}` : ""}
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
