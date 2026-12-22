import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import {
  AlertTriangle,
  CheckCheck,
  CheckCircle2,
  Clock,
  CreditCard,
  Plus,
  RotateCcw,
  Search,
  ShieldAlert,
  ShieldCheck,
  Wallet,
  X,
  XCircle,
} from "lucide-react";
import { useAuth } from "@/app/AuthContext";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { extractApiError } from "@/lib/apiClient";
import { formatMoney } from "@/lib/utils";
import { fetchOrders } from "@/features/orders/api";
import type { PaymentItem, PaymentMethodCode, PaymentRecordStatus } from "@/types/api";
import {
  bulkReconcilePaymentsRequest,
  confirmPaymentRequest,
  createRefundRequest,
  fetchPaymentReconciliation,
  fetchPayments,
  fetchRefunds,
  reconcilePaymentRequest,
  recordPaymentRequest,
  rejectPaymentRequest,
} from "../api";
import {
  MANUAL_PAYMENT_METHOD_OPTIONS,
  NIGERIAN_BANKS,
  PAYMENT_METHOD_LABELS,
  PAYMENT_METHOD_OPTIONS,
  PAYMENT_RECORD_STATUS_META,
  recordPaymentSchema,
  recordRefundSchema,
  type RecordPaymentFormValues,
  type RecordRefundFormValues,
} from "../schemas";

type ActiveTab = "TRANSACTIONS" | "REFUNDS" | "RECONCILIATION";

export function PaymentsPage() {
  const { activeBusiness, can } = useAuth();
  const queryClient = useQueryClient();
  const currency = activeBusiness?.currency || "NGN";
  const canConfirm = can("payments.confirm");

  const [tab, setTab] = useState<ActiveTab>("TRANSACTIONS");
  const [search, setSearch] = useState("");
  const [methodFilter, setMethodFilter] = useState<PaymentMethodCode | "">("");
  const [statusFilter, setStatusFilter] = useState<PaymentRecordStatus | "">("");
  const [reconciledFilter, setReconciledFilter] = useState<"" | "true" | "false">("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");

  const [recordOpen, setRecordOpen] = useState(false);
  const [refundOpen, setRefundOpen] = useState(false);
  const [rejectingPayment, setRejectingPayment] = useState<PaymentItem | null>(null);
  const [rejectReason, setRejectReason] = useState("");

  const reconciliationQuery = useQuery({
    queryKey: ["payment-reconciliation", activeBusiness?.id, dateFrom, dateTo],
    queryFn: () =>
      fetchPaymentReconciliation({
        date_from: dateFrom || undefined,
        date_to: dateTo || undefined,
      }),
    enabled: Boolean(activeBusiness),
  });

  const paymentsQuery = useQuery({
    queryKey: [
      "payments",
      activeBusiness?.id,
      search,
      methodFilter,
      statusFilter,
      reconciledFilter,
    ],
    queryFn: () =>
      fetchPayments({
        search: search.trim() || undefined,
        method: methodFilter,
        status: statusFilter,
        reconciled: reconciledFilter,
      }),
    enabled: Boolean(activeBusiness),
  });

  const refundsQuery = useQuery({
    queryKey: ["refunds", activeBusiness?.id, search],
    queryFn: () => fetchRefunds({ search: search.trim() || undefined }),
    enabled: Boolean(activeBusiness) && (tab === "REFUNDS" || refundOpen),
  });

  const ordersQuery = useQuery({
    queryKey: ["orders-for-payments", activeBusiness?.id],
    queryFn: () => fetchOrders(),
    enabled: Boolean(activeBusiness) && (recordOpen || refundOpen) && can("orders.view"),
  });

  const paymentForm = useForm<RecordPaymentFormValues>({
    resolver: zodResolver(recordPaymentSchema),
    defaultValues: {
      order: "",
      amount: 0,
      method: "BANK_TRANSFER",
      status: "COMPLETED",
      provider_reference: "",
      sender_name: "",
      bank_name: "",
      notes: "",
    },
  });

  const refundForm = useForm<RecordRefundFormValues>({
    resolver: zodResolver(recordRefundSchema),
    defaultValues: {
      order: "",
      payment: "",
      amount: 0,
      reason: "",
      method: "BANK_TRANSFER",
      reference: "",
      notes: "",
      mark_order_refunded: false,
    },
  });

  const invalidateAllPaymentQueries = () => {
    queryClient.invalidateQueries({ queryKey: ["payments"] });
    queryClient.invalidateQueries({ queryKey: ["refunds"] });
    queryClient.invalidateQueries({ queryKey: ["payment-reconciliation"] });
    queryClient.invalidateQueries({ queryKey: ["orders"] });
    queryClient.invalidateQueries({ queryKey: ["order-detail"] });
    queryClient.invalidateQueries({ queryKey: ["crm-summary"] });
  };

  const recordMutation = useMutation({
    mutationFn: recordPaymentRequest,
    onSuccess: (created) => {
      toast.success(`Payment ${created.provider_reference} recorded!`);
      invalidateAllPaymentQueries();
      setRecordOpen(false);
      paymentForm.reset();
    },
    onError: (err) => toast.error(extractApiError(err, "Could not record payment.")),
  });

  const confirmMutation = useMutation({
    mutationFn: (id: string) => confirmPaymentRequest(id, "Verified on bank statement"),
    onSuccess: (updated) => {
      toast.success(`Confirmed ${formatMoney(updated.amount, currency)} for ${updated.order_number}`);
      invalidateAllPaymentQueries();
    },
    onError: (err) => toast.error(extractApiError(err, "Could not confirm payment.")),
  });

  const rejectMutation = useMutation({
    mutationFn: ({ id, reason }: { id: string; reason: string }) =>
      rejectPaymentRequest(id, reason),
    onSuccess: () => {
      toast.success("Unverified payment claim marked Rejected.");
      invalidateAllPaymentQueries();
      setRejectingPayment(null);
      setRejectReason("");
    },
    onError: (err) => toast.error(extractApiError(err, "Could not reject payment.")),
  });

  const reconcileMutation = useMutation({
    mutationFn: ({ id, reconciled }: { id: string; reconciled: boolean }) =>
      reconcilePaymentRequest(id, reconciled),
    onSuccess: (updated) => {
      toast.success(
        updated.reconciled
          ? `${updated.provider_reference} marked Reconciled`
          : `${updated.provider_reference} unmarked`
      );
      invalidateAllPaymentQueries();
    },
    onError: (err) => toast.error(extractApiError(err, "Reconciliation update failed.")),
  });

  const bulkReconcileMutation = useMutation({
    mutationFn: bulkReconcilePaymentsRequest,
    onSuccess: (res) => {
      toast.success(`Reconciled ${res.reconciled_count} verified payment(s).`);
      invalidateAllPaymentQueries();
    },
    onError: (err) => toast.error(extractApiError(err, "Bulk reconciliation failed.")),
  });

  const refundMutation = useMutation({
    mutationFn: createRefundRequest,
    onSuccess: (created) => {
      toast.success(`Refund ${created.reference} recorded (${formatMoney(created.amount, currency)})`);
      invalidateAllPaymentQueries();
      setRefundOpen(false);
      refundForm.reset();
    },
    onError: (err) => toast.error(extractApiError(err, "Could not process refund.")),
  });

  const payments = paymentsQuery.data || [];
  const refunds = refundsQuery.data || [];
  const summary = reconciliationQuery.data;

  const unreconciledVisibleIds = useMemo(
    () =>
      payments
        .filter((p) => (p.status === "COMPLETED" || p.status === "REFUNDED") && !p.reconciled)
        .map((p) => p.id),
    [payments]
  );

  const openQuickRefundModal = (payment?: PaymentItem) => {
    if (payment) {
      const remaining = Math.max(
        0,
        Number(payment.amount) - Number(payment.refunded_amount || 0)
      );
      refundForm.reset({
        order: payment.order,
        payment: payment.id,
        amount: remaining,
        reason: "",
        method:
          payment.method === "FLUTTERWAVE" || payment.method === "STRIPE"
            ? "BANK_TRANSFER"
            : payment.method,
        reference: "",
        notes: "",
        mark_order_refunded: false,
      });
    } else {
      refundForm.reset({
        order: "",
        payment: "",
        amount: 0,
        reason: "",
        method: "BANK_TRANSFER",
        reference: "",
        notes: "",
        mark_order_refunded: false,
      });
    }
    setRefundOpen(true);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-slate-900 dark:text-white">
            Payments, Refunds &amp; Reconciliation
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Verify bank transfers, monitor signed Paystack settlements, issue refunds, and reconcile cash flow.
          </p>
        </div>

        {canConfirm && (
          <div className="flex flex-wrap items-center gap-2.5">
            <Button variant="outline" onClick={() => openQuickRefundModal()}>
              <RotateCcw className="h-4 w-4 text-rose-600" />
              Issue Refund
            </Button>
            <Button onClick={() => setRecordOpen(true)}>
              <Plus className="h-4 w-4" />
              Record Payment
            </Button>
          </div>
        )}
      </div>

      {/* Security Banner */}
      <div className="rounded-2xl bg-[#0B132B] text-slate-100 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start sm:items-center gap-3">
          <ShieldCheck className="h-5 w-5 text-violet-400 shrink-0 mt-0.5 sm:mt-0" />
          <p className="text-xs text-slate-200">
            <strong className="text-white">Zero-Trust Payment Policy:</strong> Customer transfer
            claims stay <span className="text-amber-300 font-semibold">PENDING</span> until you
            verify your actual bank alert, and Paystack transactions require a cryptographic{" "}
            <span className="font-mono text-violet-300">HMAC-SHA512</span> signature.
          </p>
        </div>
        {canConfirm && unreconciledVisibleIds.length > 0 && (
          <Button
            size="sm"
            variant="secondary"
            disabled={bulkReconcileMutation.isPending}
            onClick={() => bulkReconcileMutation.mutate(unreconciledVisibleIds)}
          >
            <CheckCheck className="h-3.5 w-3.5" />
            Reconcile {unreconciledVisibleIds.length} Verified
          </Button>
        )}
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card>
          <CardContent className="p-5 flex items-center justify-between">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Net Settled Cash
              </p>
              <p className="text-xl font-extrabold mt-1 text-emerald-600">
                {formatMoney(summary?.net_settled_revenue || 0, currency)}
              </p>
              <p className="text-[11px] text-slate-400 mt-0.5">
                Gross: {formatMoney(summary?.gross_collected || 0, currency)} · Fees:{" "}
                {formatMoney(summary?.gateway_fees_total || 0, currency)}
              </p>
            </div>
            <div className="h-10 w-10 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 flex items-center justify-center">
              <Wallet className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-5 flex items-center justify-between">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Awaiting Bank Check
              </p>
              <p className="text-xl font-extrabold mt-1 text-amber-600">
                {formatMoney(summary?.pending_confirmations_amount || 0, currency)}
              </p>
              <p className="text-[11px] text-slate-400 mt-0.5">
                {summary?.pending_confirmations_count ?? 0} unverified claim(s)
              </p>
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
                Unreconciled Cash
              </p>
              <p className="text-xl font-extrabold mt-1 text-violet-600">
                {formatMoney(summary?.unreconciled_amount || 0, currency)}
              </p>
              <p className="text-[11px] text-slate-400 mt-0.5">
                {summary?.unreconciled_count ?? 0} pending statement match
              </p>
            </div>
            <div className="h-10 w-10 rounded-xl bg-violet-50 dark:bg-violet-950/60 text-violet-600 flex items-center justify-center">
              <CreditCard className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-5 flex items-center justify-between">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Refunds / Receivables
              </p>
              <p className="text-xl font-extrabold mt-1 text-rose-600">
                {formatMoney(summary?.total_refunded || 0, currency)}
              </p>
              <p className="text-[11px] text-slate-400 mt-0.5">
                Unpaid orders: {formatMoney(summary?.outstanding_order_receivables || 0, currency)}
              </p>
            </div>
            <div className="h-10 w-10 rounded-xl bg-rose-50 dark:bg-rose-950/60 text-rose-600 flex items-center justify-center">
              <RotateCcw className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Tabs */}
      <div className="inline-flex rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-1 gap-1">
        {(
          [
            { id: "TRANSACTIONS", label: "Transactions & Verification" },
            { id: "REFUNDS", label: "Refund Records" },
            { id: "RECONCILIATION", label: "Reconciliation Report" },
          ] as const
        ).map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition cursor-pointer ${
              tab === t.id
                ? "bg-violet-600 text-white shadow-xs"
                : "text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === "TRANSACTIONS" && (
        <>
          {/* Filters */}
          <Card>
            <CardContent className="p-4 grid grid-cols-1 md:grid-cols-4 gap-3">
              <div className="relative">
                <Search className="h-4 w-4 text-slate-400 absolute left-3.5 top-3" />
                <Input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search ref, order #, sender, bank..."
                  className="pl-9"
                />
              </div>

              <select
                value={methodFilter}
                onChange={(e) => setMethodFilter(e.target.value as PaymentMethodCode | "")}
                className="h-10 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 px-3 text-sm"
              >
                <option value="">All Payment Methods</option>
                {PAYMENT_METHOD_OPTIONS.map((m) => (
                  <option key={m.value} value={m.value}>
                    {m.label}
                  </option>
                ))}
              </select>

              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as PaymentRecordStatus | "")}
                className="h-10 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 px-3 text-sm"
              >
                <option value="">All Verification Statuses</option>
                {Object.entries(PAYMENT_RECORD_STATUS_META).map(([code, meta]) => (
                  <option key={code} value={code}>
                    {meta.label}
                  </option>
                ))}
              </select>

              <select
                value={reconciledFilter}
                onChange={(e) => setReconciledFilter(e.target.value as "" | "true" | "false")}
                className="h-10 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 px-3 text-sm"
              >
                <option value="">All Reconciliation States</option>
                <option value="false">Unreconciled Only</option>
                <option value="true">Reconciled Only</option>
              </select>
            </CardContent>
          </Card>

          {/* Transactions Table */}
          <Card className="overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="bg-slate-50 dark:bg-slate-950/60 text-xs uppercase text-slate-500 border-b border-slate-200/80 dark:border-slate-800">
                  <tr>
                    <th className="px-4 py-3.5 font-semibold">Reference / Date</th>
                    <th className="px-4 py-3.5 font-semibold">Order &amp; Buyer</th>
                    <th className="px-4 py-3.5 font-semibold">Method / Bank</th>
                    <th className="px-4 py-3.5 font-semibold">Amount</th>
                    <th className="px-4 py-3.5 font-semibold">Status</th>
                    <th className="px-4 py-3.5 font-semibold">Reconciled</th>
                    <th className="px-4 py-3.5 font-semibold text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800">
                  {paymentsQuery.isLoading ? (
                    <tr>
                      <td colSpan={7} className="px-4 py-10 text-center text-slate-500">
                        Loading payment transactions...
                      </td>
                    </tr>
                  ) : payments.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="px-4 py-12 text-center text-slate-500">
                        No payment records match your filters yet.
                      </td>
                    </tr>
                  ) : (
                    payments.map((p) => {
                      const stMeta =
                        PAYMENT_RECORD_STATUS_META[p.status] ||
                        PAYMENT_RECORD_STATUS_META.PENDING;
                      return (
                        <tr
                          key={p.id}
                          className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition"
                        >
                          <td className="px-4 py-3.5">
                            <p className="font-mono font-bold text-xs text-slate-900 dark:text-white">
                              {p.provider_reference}
                            </p>
                            <p className="text-[11px] text-slate-400">
                              {new Date(p.paid_at || p.created_at).toLocaleString()}
                            </p>
                          </td>
                          <td className="px-4 py-3.5">
                            <p className="font-bold text-violet-700 dark:text-violet-300">
                              {p.order_number}
                            </p>
                            <p className="text-xs text-slate-500">{p.customer_name}</p>
                          </td>
                          <td className="px-4 py-3.5 text-xs">
                            <p className="font-semibold">
                              {PAYMENT_METHOD_LABELS[p.method] || p.method}
                            </p>
                            {(p.bank_name || p.sender_name) && (
                              <p className="text-slate-400">
                                {[p.bank_name, p.sender_name].filter(Boolean).join(" · ")}
                              </p>
                            )}
                          </td>
                          <td className="px-4 py-3.5">
                            <p className="font-extrabold">
                              {formatMoney(p.amount, p.currency || currency)}
                            </p>
                            {Number(p.gateway_fee) > 0 && (
                              <p className="text-[11px] text-slate-400">
                                Fee: {formatMoney(p.gateway_fee, p.currency || currency)}
                              </p>
                            )}
                            {Number(p.refunded_amount) > 0 && (
                              <p className="text-[11px] text-rose-600 font-semibold">
                                Refunded: -{formatMoney(p.refunded_amount, p.currency || currency)}
                              </p>
                            )}
                          </td>
                          <td className="px-4 py-3.5">
                            <Badge variant={stMeta.variant}>{stMeta.label}</Badge>
                          </td>
                          <td className="px-4 py-3.5">
                            {p.status === "COMPLETED" || p.status === "REFUNDED" ? (
                              <button
                                type="button"
                                disabled={!canConfirm || reconcileMutation.isPending}
                                onClick={() =>
                                  reconcileMutation.mutate({
                                    id: p.id,
                                    reconciled: !p.reconciled,
                                  })
                                }
                                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold cursor-pointer disabled:cursor-not-allowed ${
                                  p.reconciled
                                    ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/70 dark:text-emerald-300"
                                    : "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300"
                                }`}
                              >
                                <CheckCircle2 className="h-3.5 w-3.5" />
                                {p.reconciled ? "Reconciled" : "Mark Match"}
                              </button>
                            ) : (
                              <span className="text-xs text-slate-400">—</span>
                            )}
                          </td>
                          <td className="px-4 py-3.5 text-right">
                            <div className="inline-flex items-center gap-1.5">
                              {canConfirm && p.status === "PENDING" && p.method !== "PAYSTACK" && (
                                <>
                                  <Button
                                    size="sm"
                                    onClick={() => confirmMutation.mutate(p.id)}
                                    disabled={confirmMutation.isPending}
                                  >
                                    <CheckCircle2 className="h-3.5 w-3.5" />
                                    Confirm
                                  </Button>
                                  <Button
                                    size="sm"
                                    variant="outline"
                                    onClick={() => {
                                      setRejectingPayment(p);
                                      setRejectReason("Transfer not seen on bank statement");
                                    }}
                                  >
                                    <XCircle className="h-3.5 w-3.5 text-rose-600" />
                                    Reject
                                  </Button>
                                </>
                              )}
                              {canConfirm &&
                                p.status === "COMPLETED" &&
                                Number(p.refunded_amount) < Number(p.amount) && (
                                  <Button
                                    size="sm"
                                    variant="outline"
                                    onClick={() => openQuickRefundModal(p)}
                                  >
                                    <RotateCcw className="h-3.5 w-3.5" />
                                    Refund
                                  </Button>
                                )}
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </Card>
        </>
      )}

      {tab === "REFUNDS" && (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 dark:bg-slate-950/60 text-xs uppercase text-slate-500 border-b border-slate-200/80 dark:border-slate-800">
                <tr>
                  <th className="px-4 py-3.5 font-semibold">Refund Ref</th>
                  <th className="px-4 py-3.5 font-semibold">Order &amp; Customer</th>
                  <th className="px-4 py-3.5 font-semibold">Original Payment</th>
                  <th className="px-4 py-3.5 font-semibold">Reason</th>
                  <th className="px-4 py-3.5 font-semibold">Amount</th>
                  <th className="px-4 py-3.5 font-semibold">Processed By</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800">
                {refundsQuery.isLoading ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-10 text-center text-slate-500">
                      Loading refund records...
                    </td>
                  </tr>
                ) : refunds.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-12 text-center text-slate-500">
                      No customer refunds have been issued yet.
                    </td>
                  </tr>
                ) : (
                  refunds.map((r) => (
                    <tr key={r.id}>
                      <td className="px-4 py-3.5">
                        <p className="font-mono font-bold text-xs">{r.reference}</p>
                        <p className="text-[11px] text-slate-400">
                          {new Date(r.refunded_at).toLocaleString()}
                        </p>
                      </td>
                      <td className="px-4 py-3.5">
                        <p className="font-bold text-violet-700 dark:text-violet-300">
                          {r.order_number}
                        </p>
                        <p className="text-xs text-slate-500">{r.customer_name}</p>
                      </td>
                      <td className="px-4 py-3.5 text-xs font-mono text-slate-500">
                        {r.payment_reference || PAYMENT_METHOD_LABELS[r.method] || r.method}
                      </td>
                      <td className="px-4 py-3.5 text-xs max-w-xs">{r.reason}</td>
                      <td className="px-4 py-3.5 font-extrabold text-rose-600">
                        -{formatMoney(r.amount, r.currency || currency)}
                      </td>
                      <td className="px-4 py-3.5 text-xs text-slate-500">
                        {r.processed_by_email || "Workspace Admin"}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {tab === "RECONCILIATION" && (
        <div className="space-y-4">
          <Card>
            <CardContent className="p-4 flex flex-wrap items-end gap-3">
              <div>
                <Label>Settlement Date From</Label>
                <Input
                  type="date"
                  value={dateFrom}
                  onChange={(e) => setDateFrom(e.target.value)}
                  className="mt-1"
                />
              </div>
              <div>
                <Label>Settlement Date To</Label>
                <Input
                  type="date"
                  value={dateTo}
                  onChange={(e) => setDateTo(e.target.value)}
                  className="mt-1"
                />
              </div>
              {(dateFrom || dateTo) && (
                <Button
                  variant="outline"
                  onClick={() => {
                    setDateFrom("");
                    setDateTo("");
                  }}
                >
                  Clear Dates
                </Button>
              )}
            </CardContent>
          </Card>

          {/* Discrepancy & Stale Pending Alerts */}
          {summary && summary.discrepancies.length > 0 && (
            <Card className="border-amber-300 dark:border-amber-800 bg-amber-50/50 dark:bg-amber-950/20">
              <CardContent className="p-5 space-y-2.5">
                <div className="flex items-center gap-2 text-amber-800 dark:text-amber-300 font-extrabold text-sm">
                  <AlertTriangle className="h-4 w-4" />
                  Reconciliation Attention Required ({summary.discrepancies.length})
                </div>
                <div className="space-y-1.5 text-xs">
                  {summary.discrepancies.map((d, idx) => (
                    <p key={idx} className="text-amber-900 dark:text-amber-200">
                      <strong>{d.order_number}:</strong> {d.detail}
                    </p>
                  ))}
                </div>
              </CardContent>
            </Card>
          )}

          {/* Method Breakdown Table */}
          <Card className="overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800">
              <h3 className="font-extrabold text-sm">Settlement Breakdown by Payment Channel</h3>
              <p className="text-xs text-slate-500">
                Compare collected totals per channel against your bank statement and Paystack payouts.
              </p>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="bg-slate-50 dark:bg-slate-950/60 text-xs uppercase text-slate-500 border-b border-slate-200/80 dark:border-slate-800">
                  <tr>
                    <th className="px-4 py-3 font-semibold">Payment Method</th>
                    <th className="px-4 py-3 font-semibold">Verified Count</th>
                    <th className="px-4 py-3 font-semibold">Gross Collected</th>
                    <th className="px-4 py-3 font-semibold">Reconciled</th>
                    <th className="px-4 py-3 font-semibold">Unreconciled</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800">
                  {!summary || summary.by_method.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="px-4 py-10 text-center text-slate-500">
                        No verified payments recorded in this date range.
                      </td>
                    </tr>
                  ) : (
                    summary.by_method.map((row) => (
                      <tr key={row.method}>
                        <td className="px-4 py-3.5 font-bold">{row.label}</td>
                        <td className="px-4 py-3.5">{row.count}</td>
                        <td className="px-4 py-3.5 font-extrabold">
                          {formatMoney(row.total_amount, currency)}
                        </td>
                        <td className="px-4 py-3.5 text-emerald-600 font-semibold">
                          {formatMoney(row.reconciled_amount, currency)}
                        </td>
                        <td className="px-4 py-3.5 text-amber-600 font-semibold">
                          {formatMoney(row.unreconciled_amount, currency)}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </Card>
        </div>
      )}

      {/* Record Manual Payment Modal */}
      {recordOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-lg w-full shadow-2xl">
            <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <h2 className="text-base font-extrabold">Record Order Payment</h2>
              <button
                type="button"
                onClick={() => setRecordOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form
              onSubmit={paymentForm.handleSubmit((vals) => recordMutation.mutate(vals))}
              className="p-6 space-y-4"
            >
              <div>
                <Label>Order *</Label>
                <select
                  {...paymentForm.register("order")}
                  onChange={(e) => {
                    const ordId = e.target.value;
                    paymentForm.setValue("order", ordId);
                    const ord = (ordersQuery.data || []).find((o) => o.id === ordId);
                    if (ord && Number(ord.balance_due) > 0) {
                      paymentForm.setValue("amount", Number(ord.balance_due));
                      paymentForm.setValue("sender_name", ord.customer_name);
                    }
                  }}
                  className="mt-1 h-10 w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 px-3 text-sm"
                >
                  <option value="">Select order...</option>
                  {(ordersQuery.data || []).map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.order_number} — {o.customer_name} (Due:{" "}
                      {formatMoney(o.balance_due, o.currency || currency)})
                    </option>
                  ))}
                </select>
                {paymentForm.formState.errors.order && (
                  <p className="text-xs text-rose-600 mt-1">
                    {paymentForm.formState.errors.order.message}
                  </p>
                )}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <Label>Amount ({currency}) *</Label>
                  <Input
                    type="number"
                    step="0.01"
                    {...paymentForm.register("amount")}
                    className="mt-1"
                  />
                  {paymentForm.formState.errors.amount && (
                    <p className="text-xs text-rose-600 mt-1">
                      {paymentForm.formState.errors.amount.message}
                    </p>
                  )}
                </div>
                <div>
                  <Label>Payment Method *</Label>
                  <select
                    {...paymentForm.register("method")}
                    className="mt-1 h-10 w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 px-3 text-sm"
                  >
                    {MANUAL_PAYMENT_METHOD_OPTIONS.map((m) => (
                      <option key={m.value} value={m.value}>
                        {m.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <Label>Verification Status</Label>
                  <select
                    {...paymentForm.register("status")}
                    className="mt-1 h-10 w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 px-3 text-sm"
                  >
                    <option value="COMPLETED">Verified (Bank Alert Seen)</option>
                    <option value="PENDING">Pending Verification</option>
                  </select>
                </div>
                <div>
                  <Label>Bank / Session Reference</Label>
                  <Input
                    {...paymentForm.register("provider_reference")}
                    placeholder="Auto-generated if blank"
                    className="mt-1 font-mono text-xs"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <Label>Sender Account Name</Label>
                  <Input
                    {...paymentForm.register("sender_name")}
                    placeholder="Payer name"
                    className="mt-1"
                  />
                </div>
                <div>
                  <Label>Sender Bank</Label>
                  <select
                    {...paymentForm.register("bank_name")}
                    className="mt-1 h-10 w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 px-3 text-sm"
                  >
                    <option value="">Select bank (optional)...</option>
                    {NIGERIAN_BANKS.map((b) => (
                      <option key={b} value={b}>
                        {b}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <Label>Internal Notes</Label>
                <Input
                  {...paymentForm.register("notes")}
                  placeholder="e.g. Confirmed via Moniepoint POS receipt"
                  className="mt-1"
                />
              </div>

              <div className="pt-2 flex justify-end gap-2">
                <Button type="button" variant="outline" onClick={() => setRecordOpen(false)}>
                  Cancel
                </Button>
                <Button type="submit" disabled={recordMutation.isPending}>
                  {recordMutation.isPending ? "Saving..." : "Save Payment"}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Issue Refund Modal */}
      {refundOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-lg w-full shadow-2xl">
            <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <h2 className="text-base font-extrabold">Record Customer Refund</h2>
              <button
                type="button"
                onClick={() => setRefundOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form
              onSubmit={refundForm.handleSubmit((vals) => refundMutation.mutate(vals))}
              className="p-6 space-y-4"
            >
              <div>
                <Label>Paid Order *</Label>
                <select
                  {...refundForm.register("order")}
                  className="mt-1 h-10 w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 px-3 text-sm"
                >
                  <option value="">Select paid order...</option>
                  {(ordersQuery.data || [])
                    .filter((o) => Number(o.amount_paid) > 0)
                    .map((o) => (
                      <option key={o.id} value={o.id}>
                        {o.order_number} — {o.customer_name} (Paid:{" "}
                        {formatMoney(o.amount_paid, o.currency || currency)})
                      </option>
                    ))}
                </select>
                {refundForm.formState.errors.order && (
                  <p className="text-xs text-rose-600 mt-1">
                    {refundForm.formState.errors.order.message}
                  </p>
                )}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <Label>Refund Amount ({currency}) *</Label>
                  <Input
                    type="number"
                    step="0.01"
                    {...refundForm.register("amount")}
                    className="mt-1"
                  />
                  {refundForm.formState.errors.amount && (
                    <p className="text-xs text-rose-600 mt-1">
                      {refundForm.formState.errors.amount.message}
                    </p>
                  )}
                </div>
                <div>
                  <Label>Refund Channel</Label>
                  <select
                    {...refundForm.register("method")}
                    className="mt-1 h-10 w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 px-3 text-sm"
                  >
                    {MANUAL_PAYMENT_METHOD_OPTIONS.map((m) => (
                      <option key={m.value} value={m.value}>
                        {m.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <Label>Refund Reason *</Label>
                <Input
                  {...refundForm.register("reason")}
                  placeholder="e.g. Returned wrong size / Out-of-stock item refund"
                  className="mt-1"
                />
                {refundForm.formState.errors.reason && (
                  <p className="text-xs text-rose-600 mt-1">
                    {refundForm.formState.errors.reason.message}
                  </p>
                )}
              </div>

              <div>
                <Label>Transfer / Refund Reference (Optional)</Label>
                <Input
                  {...refundForm.register("reference")}
                  placeholder="Auto-generated if blank"
                  className="mt-1 font-mono text-xs"
                />
              </div>

              <label className="inline-flex items-center gap-2 text-xs font-semibold cursor-pointer">
                <input
                  type="checkbox"
                  {...refundForm.register("mark_order_refunded")}
                  className="h-4 w-4 rounded border-slate-300 text-violet-600"
                />
                Also transition order status to REFUNDED
              </label>

              <div className="pt-2 flex justify-end gap-2">
                <Button type="button" variant="outline" onClick={() => setRefundOpen(false)}>
                  Cancel
                </Button>
                <Button type="submit" variant="destructive" disabled={refundMutation.isPending}>
                  {refundMutation.isPending ? "Processing..." : "Confirm Refund"}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Reject Unverified Payment Modal */}
      {rejectingPayment && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-md w-full shadow-2xl p-6 space-y-4">
            <div className="flex items-center gap-2 text-rose-600 font-extrabold text-base">
              <ShieldAlert className="h-5 w-5" />
              Reject Unverified Transfer Claim
            </div>
            <p className="text-xs text-slate-500">
              Rejecting <strong>{rejectingPayment.provider_reference}</strong> (
              {formatMoney(rejectingPayment.amount, currency)}) keeps order{" "}
              <strong>{rejectingPayment.order_number}</strong> unpaid.
            </p>
            <div>
              <Label>Rejection Reason</Label>
              <Input
                value={rejectReason}
                onChange={(e) => setRejectReason(e.target.value)}
                className="mt-1"
              />
            </div>
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setRejectingPayment(null)}>
                Cancel
              </Button>
              <Button
                variant="destructive"
                disabled={rejectMutation.isPending}
                onClick={() =>
                  rejectMutation.mutate({
                    id: rejectingPayment.id,
                    reason: rejectReason || "Not received on bank statement",
                  })
                }
              >
                Reject Claim
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
