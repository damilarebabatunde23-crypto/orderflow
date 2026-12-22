import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Check, CreditCard, Crown, Receipt, ShieldAlert } from "lucide-react";
import { useAuth } from "@/app/AuthContext";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { apiClient, extractApiError } from "@/lib/apiClient";
import { formatMoney } from "@/lib/utils";
import type {
  BusinessSubscriptionItem,
  PaginatedResponse,
  SubscriptionInvoiceItem,
  SubscriptionPlanItem,
} from "@/types/api";

function unwrap<T>(data: PaginatedResponse<T> | T[]): T[] {
  return Array.isArray(data) ? data : data.results;
}

export function SubscriptionsPage() {
  const { activeBusiness, can } = useAuth();
  const queryClient = useQueryClient();
  const canManage = can("subscriptions.manage");

  const plansQuery = useQuery({
    queryKey: ["subscription-plans"],
    queryFn: async () => {
      const { data } = await apiClient.get<
        PaginatedResponse<SubscriptionPlanItem> | SubscriptionPlanItem[]
      >("/subscription-plans/");
      return unwrap(data);
    },
  });

  const currentQuery = useQuery({
    queryKey: ["subscription-current", activeBusiness?.id],
    queryFn: async () => {
      const { data } = await apiClient.get<BusinessSubscriptionItem>("/subscriptions/current/");
      return data;
    },
    enabled: Boolean(activeBusiness),
  });

  const invoicesQuery = useQuery({
    queryKey: ["subscription-invoices", activeBusiness?.id],
    queryFn: async () => {
      const { data } = await apiClient.get<SubscriptionInvoiceItem[]>("/subscriptions/invoices/");
      return data;
    },
    enabled: Boolean(activeBusiness),
  });

  const changePlanMutation = useMutation({
    mutationFn: async (planId: string) => {
      const { data } = await apiClient.patch<{
        requires_payment?: boolean;
        checkout_url?: string;
        message?: string;
        plan_detail?: SubscriptionPlanItem;
      }>("/subscriptions/current/", { plan: planId });
      return data;
    },
    onSuccess: (res) => {
      if (res.requires_payment && res.checkout_url) {
        toast.info(res.message || "Redirecting to Paystack checkout...");
        window.location.href = res.checkout_url;
        return;
      }
      toast.success(`Subscription updated to ${res.plan_detail?.name || "selected plan"}!`);
      queryClient.invalidateQueries({ queryKey: ["subscription-current"] });
      queryClient.invalidateQueries({ queryKey: ["subscription-invoices"] });
    },
    onError: (err) => toast.error(extractApiError(err, "Could not change plan.")),
  });

  const cancelMutation = useMutation({
    mutationFn: async () => {
      const { data } = await apiClient.post("/subscriptions/cancel/");
      return data;
    },
    onSuccess: () => {
      toast.info("Subscription will cancel at the end of the current billing period.");
      queryClient.invalidateQueries({ queryKey: ["subscription-current"] });
    },
    onError: (err) => toast.error(extractApiError(err, "Could not schedule cancellation.")),
  });

  const sub = currentQuery.data;
  const plans = plansQuery.data || [];
  const invoices = invoicesQuery.data || [];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight">Subscription &amp; Billing</h1>
        <p className="text-sm text-slate-500">
          Manage your OrderFlow NG plan, track workspace limits, and download billing history.
        </p>
      </div>

      {/* Grace period / expiry banner */}
      {sub && (sub.status === "GRACE_PERIOD" || sub.status === "EXPIRED") && (
        <div className="rounded-2xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800 p-4 flex items-center gap-3 text-xs text-rose-800 dark:text-rose-200">
          <ShieldAlert className="h-5 w-5 shrink-0" />
          <p>
            <strong>
              {sub.status === "GRACE_PERIOD"
                ? `Grace Period Active (${sub.days_remaining} day(s) left)`
                : "Subscription Expired"}
              :
            </strong>{" "}
            Renew your plan below to continue uninterrupted storefront and order operations.
          </p>
        </div>
      )}

      {/* Current Plan & Usage Meters */}
      {sub && (
        <Card>
          <CardHeader className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
            <div>
              <div className="flex items-center gap-2">
                <Crown className="h-5 w-5 text-violet-600" />
                <CardTitle className="text-lg">{sub.plan_detail.name}</CardTitle>
                <Badge
                  variant={
                    sub.status === "ACTIVE"
                      ? "success"
                      : sub.status === "TRIAL"
                      ? "default"
                      : "danger"
                  }
                >
                  {sub.status}
                </Badge>
              </div>
              <CardDescription className="mt-1">
                {formatMoney(sub.plan_detail.price_monthly, sub.plan_detail.currency)} / month ·{" "}
                {sub.days_remaining} day(s) remaining in current cycle
                {sub.cancel_at_period_end ? " · Cancellation scheduled" : ""}
              </CardDescription>
            </div>

            {canManage && !sub.cancel_at_period_end && sub.status !== "CANCELLED" && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => cancelMutation.mutate()}
                disabled={cancelMutation.isPending}
              >
                Cancel at Period End
              </Button>
            )}
          </CardHeader>

          {sub.usage && (
            <CardContent className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              {[
                {
                  label: "Products Used",
                  used: sub.usage.products_used,
                  max: sub.plan_detail.max_products,
                },
                {
                  label: "Orders This Month",
                  used: sub.usage.orders_this_month,
                  max: sub.plan_detail.max_orders_per_month,
                },
                {
                  label: "Active Team Members",
                  used: sub.usage.staff_used,
                  max: sub.plan_detail.max_staff,
                },
              ].map((m) => {
                const pct = Math.min(100, Math.round((m.used / Math.max(1, m.max)) * 100));
                return (
                  <div
                    key={m.label}
                    className="rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-3.5 space-y-2"
                  >
                    <div className="flex justify-between text-xs font-bold">
                      <span>{m.label}</span>
                      <span>
                        {m.used} / {m.max}
                      </span>
                    </div>
                    <div className="h-2 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                      <div
                        className={`h-full rounded-full ${
                          pct >= 90 ? "bg-rose-500" : "bg-violet-600"
                        }`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </CardContent>
          )}
        </Card>
      )}

      {/* Database-Driven Plan Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        {plans.map((plan) => {
          const isCurrent = sub?.plan === plan.id;
          return (
            <Card
              key={plan.id}
              className={
                isCurrent ? "border-violet-600 ring-2 ring-violet-600/20" : ""
              }
            >
              <CardHeader>
                <div className="flex items-center justify-between">
                  <CardTitle className="text-base">{plan.name}</CardTitle>
                  {isCurrent && <Badge variant="default">Current</Badge>}
                </div>
                <p className="text-2xl font-extrabold mt-2">
                  {formatMoney(plan.price_monthly, plan.currency || "NGN")}
                  <span className="text-xs font-medium text-slate-400"> / mo</span>
                </p>
                <CardDescription>{plan.description || "Full multi-tenant workspace"}</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <ul className="space-y-2 text-xs text-slate-600 dark:text-slate-300">
                  <li className="flex items-center gap-2">
                    <Check className="h-4 w-4 text-emerald-600" />
                    Up to <strong>{plan.max_products}</strong> products
                  </li>
                  <li className="flex items-center gap-2">
                    <Check className="h-4 w-4 text-emerald-600" />
                    Up to <strong>{plan.max_orders_per_month}</strong> orders / month
                  </li>
                  <li className="flex items-center gap-2">
                    <Check className="h-4 w-4 text-emerald-600" />
                    Up to <strong>{plan.max_staff}</strong> team accounts
                  </li>
                  <li className="flex items-center gap-2">
                    <Check className="h-4 w-4 text-emerald-600" />
                    {plan.has_whatsapp_api
                      ? "Official WhatsApp Cloud API"
                      : "Manual wa.me WhatsApp sharing"}
                  </li>
                  <li className="flex items-center gap-2">
                    <Check className="h-4 w-4 text-emerald-600" />
                    {plan.grace_period_days}-day billing grace period
                  </li>
                </ul>

                {canManage && (
                  <Button
                    className="w-full"
                    variant={isCurrent ? "outline" : "default"}
                    disabled={isCurrent || changePlanMutation.isPending}
                    onClick={() => changePlanMutation.mutate(plan.id)}
                  >
                    <CreditCard className="h-4 w-4" />
                    {isCurrent ? "Active Plan" : `Switch to ${plan.name}`}
                  </Button>
                )}
              </CardContent>
            </Card>
          );
        })}
      </div>

      {/* Billing History */}
      <Card className="overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center gap-2">
          <Receipt className="h-4 w-4 text-violet-600" />
          <h3 className="font-extrabold text-sm">Billing History &amp; Invoices</h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-slate-50 dark:bg-slate-950/60 text-xs uppercase text-slate-500 border-b border-slate-200 dark:border-slate-800">
              <tr>
                <th className="px-4 py-3 font-semibold">Invoice #</th>
                <th className="px-4 py-3 font-semibold">Plan</th>
                <th className="px-4 py-3 font-semibold">Amount</th>
                <th className="px-4 py-3 font-semibold">Status</th>
                <th className="px-4 py-3 font-semibold">Date</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800 text-xs">
              {invoices.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-center text-slate-400">
                    No subscription invoices generated yet.
                  </td>
                </tr>
              ) : (
                invoices.map((inv) => (
                  <tr key={inv.id}>
                    <td className="px-4 py-3 font-mono font-bold">{inv.invoice_number}</td>
                    <td className="px-4 py-3 font-semibold">{inv.plan_name}</td>
                    <td className="px-4 py-3 font-extrabold">
                      {formatMoney(inv.amount, inv.currency)}
                    </td>
                    <td className="px-4 py-3">
                      <Badge variant={inv.status === "PAID" ? "success" : "warning"}>
                        {inv.status}
                      </Badge>
                    </td>
                    <td className="px-4 py-3 text-slate-500">
                      {new Date(inv.created_at).toLocaleDateString()}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
