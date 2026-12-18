import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  AlertTriangle,
  ArrowUpRight,
  CheckCircle2,
  Clock,
  DollarSign,
  ShoppingBag,
  Wallet,
  XCircle,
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
import { api, formatCurrency } from "../lib/api";
import { StatusBadge } from "../components/StatusBadge";

export function SellerDashboardPage() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api
      .get("/analytics/dashboard/?days=30")
      .then((res) => setData(res.data))
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return (
      <div className="space-y-6 animate-pulse">
        <div className="h-8 w-56 bg-slate-200 rounded-lg" />
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {[...Array(6)].map((_, i) => (
            <div key={i} className="h-28 bg-white rounded-2xl border border-slate-200" />
          ))}
        </div>
      </div>
    );
  }

  if (!data) {
    return (
      <div className="p-8 bg-white rounded-2xl border border-slate-200 text-center text-slate-600">
        No business analytics available yet.
      </div>
    );
  }

  const { kpis, currency, sales_trend, channel_breakdown, low_stock_products, recent_orders } = data;

  const statCards = [
    {
      label: "Total Revenue",
      value: formatCurrency(kpis.total_revenue, currency),
      sub: `${formatCurrency(kpis.total_collected, currency)} collected`,
      icon: DollarSign,
      accent: "bg-purple-50 text-purple-700",
    },
    {
      label: "Total Orders",
      value: kpis.total_orders,
      sub: `${kpis.total_customers} customers`,
      icon: ShoppingBag,
      accent: "bg-indigo-50 text-indigo-700",
    },
    {
      label: "Pending Orders",
      value: kpis.pending_orders,
      sub: "Awaiting fulfillment",
      icon: Clock,
      accent: "bg-amber-50 text-amber-700",
    },
    {
      label: "Completed Orders",
      value: kpis.completed_orders,
      sub: "Delivered & closed",
      icon: CheckCircle2,
      accent: "bg-emerald-50 text-emerald-700",
    },
    {
      label: "Cancelled Orders",
      value: kpis.cancelled_orders,
      sub: "Excluded from revenue",
      icon: XCircle,
      accent: "bg-rose-50 text-rose-700",
    },
    {
      label: "Outstanding Payments",
      value: formatCurrency(kpis.outstanding_payments, currency),
      sub: "Unpaid & partial balances",
      icon: Wallet,
      accent: "bg-fuchsia-50 text-fuchsia-700",
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Seller Dashboard</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Real-time overview of your WhatsApp, Instagram, and storefront sales.
          </p>
        </div>
        <div className="flex items-center gap-2.5">
          <Link
            to="/dashboard/orders"
            className="px-4 py-2 rounded-xl bg-purple-700 hover:bg-purple-800 text-white text-sm font-semibold shadow-sm shadow-purple-200 transition"
          >
            + New Manual Order
          </Link>
          <Link
            to="/dashboard/products"
            className="px-4 py-2 rounded-xl bg-white hover:bg-slate-50 text-slate-700 text-sm font-semibold border border-slate-200 transition"
          >
            Manage Products
          </Link>
        </div>
      </div>

      {/* KPI Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
        {statCards.map((card) => {
          const Icon = card.icon;
          return (
            <div
              key={card.label}
              className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-xs hover:shadow-md hover:border-purple-200 transition"
            >
              <div className="flex items-start justify-between">
                <div>
                  <p className="text-xs font-medium text-slate-500 uppercase tracking-wider">
                    {card.label}
                  </p>
                  <p className="text-2xl font-bold text-slate-900 mt-1.5">{card.value}</p>
                  <p className="text-xs text-slate-500 mt-1">{card.sub}</p>
                </div>
                <div className={`p-2.5 rounded-xl ${card.accent}`}>
                  <Icon className="h-5 w-5" />
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 bg-white rounded-2xl border border-slate-200/80 p-5">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-base font-semibold text-slate-900">Revenue Trend (30 Days)</h2>
              <p className="text-xs text-slate-500">Daily sales across all channels</p>
            </div>
          </div>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={sales_trend}>
                <defs>
                  <linearGradient id="purpleGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#6D28D9" stopOpacity={0.25} />
                    <stop offset="95%" stopColor="#6D28D9" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                <XAxis dataKey="date" tick={{ fontSize: 11, fill: "#64748b" }} />
                <YAxis tick={{ fontSize: 11, fill: "#64748b" }} />
                <Tooltip
                  formatter={(val) => formatCurrency(val, currency)}
                  contentStyle={{ borderRadius: 12, borderColor: "#e2e8f0" }}
                />
                <Area
                  type="monotone"
                  dataKey="revenue"
                  stroke="#6D28D9"
                  strokeWidth={2.5}
                  fill="url(#purpleGrad)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200/80 p-5">
          <h2 className="text-base font-semibold text-slate-900">Sales by Channel</h2>
          <p className="text-xs text-slate-500 mb-4">WhatsApp, Instagram, Storefront & more</p>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={channel_breakdown} layout="vertical" margin={{ left: 16 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                <XAxis type="number" tick={{ fontSize: 11, fill: "#64748b" }} />
                <YAxis dataKey="channel" type="category" tick={{ fontSize: 11, fill: "#334155" }} width={80} />
                <Tooltip formatter={(val) => formatCurrency(val, currency)} />
                <Bar dataKey="revenue" fill="#7C3AED" radius={[0, 8, 8, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Recent Orders & Low Stock Alerts */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 bg-white rounded-2xl border border-slate-200/80 overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
            <h2 className="text-base font-semibold text-slate-900">Recent Orders</h2>
            <Link
              to="/dashboard/orders"
              className="text-xs font-semibold text-purple-700 hover:text-purple-800 inline-flex items-center gap-1"
            >
              View All <ArrowUpRight className="h-3.5 w-3.5" />
            </Link>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50/80 text-xs text-slate-500 uppercase">
                <tr>
                  <th className="px-5 py-3 font-medium">Order</th>
                  <th className="px-5 py-3 font-medium">Customer</th>
                  <th className="px-5 py-3 font-medium">Channel</th>
                  <th className="px-5 py-3 font-medium">Status</th>
                  <th className="px-5 py-3 font-medium">Payment</th>
                  <th className="px-5 py-3 font-medium text-right">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {recent_orders.map((order) => (
                  <tr key={order.id} className="hover:bg-slate-50/60">
                    <td className="px-5 py-3.5 font-semibold text-slate-900">{order.order_number}</td>
                    <td className="px-5 py-3.5 text-slate-700">{order.customer_name}</td>
                    <td className="px-5 py-3.5">
                      <StatusBadge value={order.channel} />
                    </td>
                    <td className="px-5 py-3.5">
                      <StatusBadge value={order.status} />
                    </td>
                    <td className="px-5 py-3.5">
                      <StatusBadge value={order.payment_status} />
                    </td>
                    <td className="px-5 py-3.5 text-right font-semibold text-slate-900">
                      {formatCurrency(order.total_amount, currency)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200/80 p-5">
          <div className="flex items-center gap-2 mb-4">
            <AlertTriangle className="h-4 w-4 text-amber-600" />
            <h2 className="text-base font-semibold text-slate-900">Low Stock Alerts</h2>
          </div>
          {low_stock_products.length === 0 ? (
            <p className="text-sm text-slate-500">All products are well stocked.</p>
          ) : (
            <div className="space-y-3">
              {low_stock_products.map((item) => (
                <div
                  key={item.id}
                  className="flex items-center justify-between p-3 rounded-xl bg-amber-50/60 border border-amber-200/60"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-slate-900 truncate">{item.name}</p>
                    <p className="text-xs text-slate-500">SKU: {item.sku || "N/A"}</p>
                  </div>
                  <span className="px-2.5 py-1 rounded-lg bg-amber-100 text-amber-800 text-xs font-bold">
                    {item.stock_quantity} left
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
