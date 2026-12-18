import React from "react";

const STATUS_STYLES = {
  PENDING: "bg-amber-50 text-amber-700 ring-amber-600/20",
  CONFIRMED: "bg-indigo-50 text-indigo-700 ring-indigo-600/20",
  PROCESSING: "bg-purple-50 text-purple-700 ring-purple-600/20",
  SHIPPED: "bg-sky-50 text-sky-700 ring-sky-600/20",
  DELIVERED: "bg-emerald-50 text-emerald-700 ring-emerald-600/20",
  COMPLETED: "bg-emerald-50 text-emerald-700 ring-emerald-600/20",
  CANCELLED: "bg-rose-50 text-rose-700 ring-rose-600/20",
  UNPAID: "bg-rose-50 text-rose-700 ring-rose-600/20",
  PARTIAL: "bg-amber-50 text-amber-700 ring-amber-600/20",
  PAID: "bg-emerald-50 text-emerald-700 ring-emerald-600/20",
  REFUNDED: "bg-slate-100 text-slate-600 ring-slate-500/20",
  WHATSAPP: "bg-emerald-50 text-emerald-700 ring-emerald-600/20",
  INSTAGRAM: "bg-fuchsia-50 text-fuchsia-700 ring-fuchsia-600/20",
  STOREFRONT: "bg-purple-50 text-purple-700 ring-purple-600/20",
  TIKTOK: "bg-slate-100 text-slate-800 ring-slate-500/20",
  MANUAL: "bg-slate-100 text-slate-700 ring-slate-500/20",
  OPEN: "bg-rose-50 text-rose-700 ring-rose-600/20",
  IN_REVIEW: "bg-amber-50 text-amber-700 ring-amber-600/20",
  RESOLVED: "bg-emerald-50 text-emerald-700 ring-emerald-600/20",
  DISMISSED: "bg-slate-100 text-slate-600 ring-slate-500/20",
  ACTIVE: "bg-emerald-50 text-emerald-700 ring-emerald-600/20",
  TRIAL: "bg-purple-50 text-purple-700 ring-purple-600/20",
  CONNECTED: "bg-emerald-50 text-emerald-700 ring-emerald-600/20",
  DISCONNECTED: "bg-slate-100 text-slate-600 ring-slate-500/20",
  PENDING_APPROVAL: "bg-amber-50 text-amber-700 ring-amber-600/20",
};

export function StatusBadge({ value }) {
  const key = String(value || "").toUpperCase();
  const style = STATUS_STYLES[key] || "bg-slate-100 text-slate-700 ring-slate-500/20";
  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset ${style}`}
    >
      {String(value || "").replace(/_/g, " ")}
    </span>
  );
}
