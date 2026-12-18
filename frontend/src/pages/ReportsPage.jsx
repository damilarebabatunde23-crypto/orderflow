import React, { useEffect, useState } from "react";
import { Download, FileSpreadsheet, FileText } from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { api, downloadBlob, formatCurrency } from "../lib/api";

export function ReportsPage() {
  const [data, setData] = useState(null);

  useEffect(() => {
    api.get("/analytics/dashboard/?days=90").then((res) => setData(res.data));
  }, []);

  if (!data) {
    return <div className="p-6 text-sm text-slate-500">Loading reports...</div>;
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Reports & Exports</h1>
          <p className="text-sm text-slate-500">
            Download CSV and PDF reports for sales, inventory, revenue, and customers.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            onClick={() => downloadBlob("/analytics/export/csv/?type=sales", "orderflow-sales.csv")}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white border border-slate-200 hover:border-purple-400 text-xs font-semibold text-slate-700"
          >
            <FileSpreadsheet className="h-4 w-4 text-emerald-600" />
            Sales CSV
          </button>
          <button
            onClick={() => downloadBlob("/analytics/export/csv/?type=inventory", "orderflow-inventory.csv")}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white border border-slate-200 hover:border-purple-400 text-xs font-semibold text-slate-700"
          >
            <FileSpreadsheet className="h-4 w-4 text-purple-600" />
            Inventory CSV
          </button>
          <button
            onClick={() => downloadBlob("/analytics/export/csv/?type=customers", "orderflow-customers.csv")}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white border border-slate-200 hover:border-purple-400 text-xs font-semibold text-slate-700"
          >
            <Download className="h-4 w-4 text-indigo-600" />
            Customers CSV
          </button>
          <button
            onClick={() => downloadBlob("/analytics/export/pdf/", "orderflow-performance-report.pdf")}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-purple-700 hover:bg-purple-800 text-white text-xs font-semibold shadow-sm"
          >
            <FileText className="h-4 w-4" />
            Export PDF Report
          </button>
        </div>
      </div>

      {/* Best Selling Products Chart */}
      <div className="bg-white rounded-2xl border border-slate-200/80 p-6">
        <h2 className="text-base font-bold text-slate-900 mb-1">Best-Selling Products</h2>
        <p className="text-xs text-slate-500 mb-4">Ranked by total product revenue</p>
        <div className="h-72">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data.best_selling_products}>
              <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
              <XAxis dataKey="product_name" tick={{ fontSize: 11, fill: "#475569" }} />
              <YAxis tick={{ fontSize: 11, fill: "#475569" }} />
              <Tooltip formatter={(val) => formatCurrency(val, data.currency)} />
              <Bar dataKey="revenue" fill="#6D28D9" radius={[8, 8, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        <div className="bg-white rounded-2xl border border-slate-200/80 p-5">
          <p className="text-xs font-semibold text-slate-500 uppercase">Customer Retention</p>
          <p className="text-2xl font-bold text-slate-900 mt-1">
            {data.kpis.repeat_customers} / {data.kpis.total_customers}
          </p>
          <p className="text-xs text-slate-500 mt-1">Repeat buyers with 2+ orders</p>
        </div>
        <div className="bg-white rounded-2xl border border-slate-200/80 p-5">
          <p className="text-xs font-semibold text-slate-500 uppercase">Collection Rate</p>
          <p className="text-2xl font-bold text-emerald-700 mt-1">
            {data.kpis.total_revenue > 0
              ? `${Math.round((data.kpis.total_collected / data.kpis.total_revenue) * 100)}%`
              : "100%"}
          </p>
          <p className="text-xs text-slate-500 mt-1">
            {formatCurrency(data.kpis.total_collected, data.currency)} collected of{" "}
            {formatCurrency(data.kpis.total_revenue, data.currency)}
          </p>
        </div>
        <div className="bg-white rounded-2xl border border-slate-200/80 p-5">
          <p className="text-xs font-semibold text-slate-500 uppercase">Low Stock Items</p>
          <p className="text-2xl font-bold text-amber-600 mt-1">
            {data.low_stock_products.length}
          </p>
          <p className="text-xs text-slate-500 mt-1">Products at or below threshold</p>
        </div>
      </div>
    </div>
  );
}
