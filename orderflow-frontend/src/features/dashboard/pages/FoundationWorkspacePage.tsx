import { useState } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import {
  AlertTriangle,
  ArrowRight,
  ExternalLink,
  ShoppingBag,
  TrendingUp,
  Truck,
  Users,
  Wallet,
} from "lucide-react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { useAuth } from "@/app/AuthContext";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { formatMoney } from "@/lib/utils";
import { fetchDashboardAnalytics } from "@/features/expenses/api";
import { DATE_RANGE_PRESETS } from "@/features/expenses/schemas";

export function FoundationWorkspacePage() {
  const { user, activeBusiness, can } = useAuth();
  const [range, setRange] = useState("30d");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");

  const analyticsQuery = useQuery({
    queryKey: ["dashboard-analytics", activeBusiness?.id, range, dateFrom, dateTo],
    queryFn: () =>
      fetchDashboardAnalytics({
        range,
        date_from: dateFrom || undefined,
        date_to: dateTo || undefined,
      }),
    enabled:
      Boolean(activeBusiness || user?.is_platform_admin) &&
      (range !== "custom" || (Boolean(dateFrom) && Boolean(dateTo))),
  });

  const data = analyticsQuery.data;
  const currency = data?.currency || activeBusiness?.currency || "NGN";
  const kpis = data?.kpis;

  return (
    <div className="space-y-6">
      {/* Header + Section 6 Date Range Filters */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-slate-900 dark:text-white">
            {activeBusiness ? activeBusiness.name : "OrderFlow NG Workspace"}
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
            Real-time business performance, true profit BI, and operations overview.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={range}
            onChange={(e) => setRange(e.target.value)}
            className="h-10 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3 text-xs font-bold"
          >
            {DATE_RANGE_PRESETS.map((p) => (
              <option key={p.value} value={p.value}>
                {p.label}
              </option>
            ))}
          </select>

          {range === "custom" && (
            <>
              <Input
                type="date"
                value={dateFrom}
                onChange={(e) => setDateFrom(e.target.value)}
                className="w-36 h-10 text-xs"
              />
              <Input
                type="date"
                value={dateTo}
                onChange={(e) => setDateTo(e.target.value)}
                className="w-36 h-10 text-xs"
              />
            </>
          )}

          {can("reports.view") && (
            <Button asChild variant="outline" size="sm">
              <Link to="/dashboard/reports">
                Full P&amp;L Report <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </Button>
          )}
          <a
            href="/api/v1/docs/"
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-xs font-semibold hover:border-violet-500 transition"
          >
            API Docs <ExternalLink className="h-3.5 w-3.5 text-violet-600" />
          </a>
        </div>
      </div>

      {/* Primary KPI Grid (Section 6) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Today&apos;s Sales</CardDescription>
            <CardTitle className="text-xl text-violet-700 dark:text-violet-300">
              {formatMoney(kpis?.today_sales || 0, currency)}
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-slate-500">
            Range revenue: {formatMoney(kpis?.total_revenue || 0, currency)}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Gross / Net Profit</CardDescription>
            <CardTitle
              className={`text-xl ${
                (kpis?.net_profit || 0) >= 0 ? "text-emerald-600" : "text-rose-600"
              }`}
            >
              {formatMoney(kpis?.net_profit || 0, currency)}
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-slate-500">
            Gross: {formatMoney(kpis?.gross_profit || 0, currency)} · Exp:{" "}
            {formatMoney(kpis?.total_expenses || 0, currency)}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Orders Pipeline</CardDescription>
            <CardTitle className="text-2xl">{kpis?.total_orders ?? 0}</CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-slate-500">
            {kpis?.pending_orders ?? 0} pending · {kpis?.completed_orders ?? 0} completed ·{" "}
            {kpis?.cancelled_orders ?? 0} cancelled
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Cash Collected vs Unpaid</CardDescription>
            <CardTitle className="text-xl text-slate-900 dark:text-white">
              {formatMoney(kpis?.total_collected || 0, currency)}
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs font-semibold text-rose-600">
            Outstanding: {formatMoney(kpis?.outstanding_payments || 0, currency)}
          </CardContent>
        </Card>
      </div>

      {/* Recharts Visualizations */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <Card className="lg:col-span-2">
          <CardHeader>
            <div className="flex items-center justify-between">
              <div>
                <CardTitle className="text-base flex items-center gap-2">
                  <TrendingUp className="h-4 w-4 text-violet-600" />
                  Sales Performance Trend
                </CardTitle>
                <CardDescription>Daily billed revenue over the selected period</CardDescription>
              </div>
              {data?.date_range && (
                <Badge variant="default">
                  {data.date_range.date_from} → {data.date_range.date_to}
                </Badge>
              )}
            </div>
          </CardHeader>
          <CardContent className="h-68">
            {!data || data.sales_trend.length === 0 ? (
              <div className="h-full flex items-center justify-center text-xs text-slate-400">
                No sales recorded in this date range yet.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={data.sales_trend}>
                  <defs>
                    <linearGradient id="ofRevGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#7C3AED" stopOpacity={0.35} />
                      <stop offset="95%" stopColor="#7C3AED" stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" opacity={0.4} />
                  <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} />
                  <Tooltip
                    formatter={(val: unknown) => [formatMoney(Number(val), currency), "Revenue"]}
                  />
                  <Area
                    type="monotone"
                    dataKey="revenue"
                    stroke="#6D28D9"
                    strokeWidth={2.5}
                    fill="url(#ofRevGrad)"
                  />
                </AreaChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base flex items-center gap-2">
              <Wallet className="h-4 w-4 text-violet-600" />
              Expense Breakdown
            </CardTitle>
            <CardDescription>Operating costs impacting net profit</CardDescription>
          </CardHeader>
          <CardContent className="h-68">
            {!data || data.expense_breakdown.every((e) => e.amount === 0) ? (
              <div className="h-full flex flex-col items-center justify-center text-center gap-2 text-xs text-slate-400">
                <p>No operating expenses logged yet.</p>
                {can("expenses.manage") && (
                  <Button asChild size="sm" variant="outline">
                    <Link to="/dashboard/expenses">Log First Expense</Link>
                  </Button>
                )}
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data.expense_breakdown} layout="vertical">
                  <CartesianGrid strokeDasharray="3 3" opacity={0.3} />
                  <XAxis type="number" tick={{ fontSize: 10 }} />
                  <YAxis type="category" dataKey="category" width={105} tick={{ fontSize: 10 }} />
                  <Tooltip
                    formatter={(val: unknown) => [formatMoney(Number(val), currency), "Cost"]}
                  />
                  <Bar dataKey="amount" fill="#6D28D9" radius={[0, 6, 6, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Operational Widgets Row */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Top Selling Products */}
        <Card>
          <CardHeader>
            <CardTitle className="text-base flex items-center gap-2">
              <ShoppingBag className="h-4 w-4 text-violet-600" />
              Top-Selling Products
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2.5 text-xs">
            {(data?.best_selling_products || []).length === 0 ? (
              <p className="text-slate-400">No product sales in this period.</p>
            ) : (
              data!.best_selling_products.slice(0, 6).map((item) => (
                <div
                  key={item.product_name}
                  className="flex items-center justify-between gap-2 py-1.5 border-b border-slate-100 dark:border-slate-800 last:border-0"
                >
                  <div className="min-w-0">
                    <p className="font-bold truncate">{item.product_name}</p>
                    <p className="text-slate-400">{item.units_sold} units sold</p>
                  </div>
                  <span className="font-extrabold shrink-0">
                    {formatMoney(item.revenue, currency)}
                  </span>
                </div>
              ))
            )}
          </CardContent>
        </Card>

        {/* Delivery Statistics & Low Stock */}
        <Card>
          <CardHeader>
            <CardTitle className="text-base flex items-center gap-2">
              <Truck className="h-4 w-4 text-violet-600" />
              Delivery &amp; Stock Alerts
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4 text-xs">
            <div className="grid grid-cols-3 gap-2 text-center">
              <div className="rounded-xl bg-amber-50 dark:bg-amber-950/40 p-2.5">
                <p className="text-lg font-extrabold text-amber-600">
                  {data?.delivery_stats.pending ?? 0}
                </p>
                <p className="text-[10px] font-semibold text-amber-800 dark:text-amber-300">
                  Pending
                </p>
              </div>
              <div className="rounded-xl bg-violet-50 dark:bg-violet-950/40 p-2.5">
                <p className="text-lg font-extrabold text-violet-600">
                  {data?.delivery_stats.in_transit ?? 0}
                </p>
                <p className="text-[10px] font-semibold text-violet-800 dark:text-violet-300">
                  In Transit
                </p>
              </div>
              <div className="rounded-xl bg-emerald-50 dark:bg-emerald-950/40 p-2.5">
                <p className="text-lg font-extrabold text-emerald-600">
                  {data?.delivery_stats.delivered ?? 0}
                </p>
                <p className="text-[10px] font-semibold text-emerald-800 dark:text-emerald-300">
                  Delivered
                </p>
              </div>
            </div>

            <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-2">
              <p className="font-bold flex items-center gap-1.5 text-amber-600">
                <AlertTriangle className="h-3.5 w-3.5" />
                Low-Stock Products ({data?.low_stock_products.length ?? 0})
              </p>
              {(data?.low_stock_products || []).length === 0 ? (
                <p className="text-slate-400">All active products are well stocked.</p>
              ) : (
                data!.low_stock_products.slice(0, 4).map((p) => (
                  <div key={p.id} className="flex items-center justify-between">
                    <span className="truncate font-medium">{p.name}</span>
                    <Badge variant={p.stock_quantity <= 0 ? "danger" : "warning"}>
                      {p.stock_quantity} left
                    </Badge>
                  </div>
                ))
              )}
            </div>
          </CardContent>
        </Card>

        {/* Recent Customers */}
        <Card>
          <CardHeader>
            <CardTitle className="text-base flex items-center gap-2">
              <Users className="h-4 w-4 text-violet-600" />
              Recent Customers ({kpis?.total_customers ?? 0})
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2.5 text-xs">
            {(data?.recent_customers || []).length === 0 ? (
              <p className="text-slate-400">No customers registered yet.</p>
            ) : (
              data!.recent_customers.slice(0, 5).map((c) => (
                <div
                  key={c.id}
                  className="flex items-center justify-between py-1.5 border-b border-slate-100 dark:border-slate-800 last:border-0"
                >
                  <div className="min-w-0">
                    <p className="font-bold truncate">{c.full_name}</p>
                    <p className="text-slate-400 truncate">
                      {c.phone}
                      {c.state ? ` · ${c.state}` : ""}
                    </p>
                  </div>
                  <Badge variant="default">{c.segment}</Badge>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
