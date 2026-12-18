import React, { useEffect, useState } from "react";
import { Building2, DollarSign, Flag, ShieldCheck, Users } from "lucide-react";
import { api, formatCurrency } from "../lib/api";
import { StatusBadge } from "../components/StatusBadge";

export function AdminPanelPage() {
  const [overview, setOverview] = useState(null);
  const [businesses, setBusinesses] = useState([]);
  const [users, setUsers] = useState([]);
  const [reports, setReports] = useState([]);
  const [activeTab, setActiveTab] = useState("businesses");

  const loadAll = async () => {
    const [ov, biz, usr, rep] = await Promise.all([
      api.get("/admin/overview/"),
      api.get("/businesses/"),
      api.get("/admin/users/"),
      api.get("/admin/reports/"),
    ]);
    setOverview(ov.data);
    setBusinesses(biz.data.results || biz.data);
    setUsers(usr.data.results || usr.data);
    setReports(rep.data.results || rep.data);
  };

  useEffect(() => {
    loadAll();
  }, []);

  const toggleSuspend = async (id) => {
    await api.post(`/businesses/${id}/toggle-suspend/`);
    loadAll();
  };

  const resolveReport = async (id, nextStatus) => {
    await api.patch(`/admin/reports/${id}/`, {
      status: nextStatus,
      resolution_notes: `Marked as ${nextStatus} by Platform Admin.`,
    });
    loadAll();
  };

  if (!overview) {
    return <div className="p-6 text-sm text-slate-500">Loading platform admin console...</div>;
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3">
        <div className="p-2.5 rounded-xl bg-purple-700 text-white">
          <ShieldCheck className="h-6 w-6" />
        </div>
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Platform Administrator Console</h1>
          <p className="text-sm text-slate-500">
            Manage businesses, users, subscriptions, platform GMV, and reports/complaints.
          </p>
        </div>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white rounded-2xl border border-slate-200 p-5">
          <div className="flex justify-between items-center text-slate-500 text-xs font-semibold uppercase">
            <span>Platform GMV</span>
            <DollarSign className="h-4 w-4 text-purple-700" />
          </div>
          <p className="text-2xl font-bold text-slate-900 mt-1.5">
            {formatCurrency(overview.platform_gmv)}
          </p>
          <p className="text-xs text-slate-500 mt-0.5">{overview.total_orders} total orders</p>
        </div>
        <div className="bg-white rounded-2xl border border-slate-200 p-5">
          <div className="flex justify-between items-center text-slate-500 text-xs font-semibold uppercase">
            <span>Businesses</span>
            <Building2 className="h-4 w-4 text-indigo-600" />
          </div>
          <p className="text-2xl font-bold text-slate-900 mt-1.5">{overview.total_businesses}</p>
          <p className="text-xs text-slate-500 mt-0.5">
            {overview.active_businesses} active • {overview.active_subscriptions} subscribed
          </p>
        </div>
        <div className="bg-white rounded-2xl border border-slate-200 p-5">
          <div className="flex justify-between items-center text-slate-500 text-xs font-semibold uppercase">
            <span>Platform Users</span>
            <Users className="h-4 w-4 text-emerald-600" />
          </div>
          <p className="text-2xl font-bold text-slate-900 mt-1.5">{overview.total_users}</p>
          <p className="text-xs text-slate-500 mt-0.5">Owners, staff, admins & buyers</p>
        </div>
        <div className="bg-white rounded-2xl border border-slate-200 p-5">
          <div className="flex justify-between items-center text-slate-500 text-xs font-semibold uppercase">
            <span>Open Reports</span>
            <Flag className="h-4 w-4 text-rose-600" />
          </div>
          <p className="text-2xl font-bold text-rose-700 mt-1.5">{overview.open_reports}</p>
          <p className="text-xs text-slate-500 mt-0.5">Pending admin review</p>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex gap-2 border-b border-slate-200 pb-2">
        {[
          { id: "businesses", label: `Businesses (${businesses.length})` },
          { id: "users", label: `Users (${users.length})` },
          { id: "reports", label: `Reports & Complaints (${reports.length})` },
        ].map((tab) => (
          <button
            key={tab.id}
            onClick={() => setActiveTab(tab.id)}
            className={`px-4 py-2 rounded-xl text-sm font-semibold transition ${
              activeTab === tab.id
                ? "bg-purple-700 text-white"
                : "text-slate-600 hover:bg-slate-100"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {activeTab === "businesses" && (
        <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs text-slate-500 uppercase">
              <tr>
                <th className="px-5 py-3.5">Business</th>
                <th className="px-5 py-3.5">Owner</th>
                <th className="px-5 py-3.5">Plan</th>
                <th className="px-5 py-3.5">Orders / Products</th>
                <th className="px-5 py-3.5">Status</th>
                <th className="px-5 py-3.5 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {businesses.map((b) => (
                <tr key={b.id}>
                  <td className="px-5 py-3.5">
                    <p className="font-semibold text-slate-900">{b.name}</p>
                    <p className="text-xs text-slate-500">/store/{b.slug}</p>
                  </td>
                  <td className="px-5 py-3.5 text-slate-600">{b.owner_email}</td>
                  <td className="px-5 py-3.5">
                    <span className="font-medium text-purple-800">{b.subscription_plan}</span>{" "}
                    <StatusBadge value={b.subscription_status} />
                  </td>
                  <td className="px-5 py-3.5 text-slate-600">
                    {b.order_count} orders • {b.product_count} products
                  </td>
                  <td className="px-5 py-3.5">
                    <StatusBadge value={b.is_suspended ? "CANCELLED" : "ACTIVE"} />
                  </td>
                  <td className="px-5 py-3.5 text-right">
                    <button
                      onClick={() => toggleSuspend(b.id)}
                      className="px-3 py-1.5 rounded-lg border border-slate-200 hover:border-purple-400 text-xs font-semibold"
                    >
                      {b.is_suspended ? "Reactivate" : "Suspend"}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {activeTab === "users" && (
        <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs text-slate-500 uppercase">
              <tr>
                <th className="px-5 py-3.5">Name</th>
                <th className="px-5 py-3.5">Email</th>
                <th className="px-5 py-3.5">Role</th>
                <th className="px-5 py-3.5">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {users.map((u) => (
                <tr key={u.id}>
                  <td className="px-5 py-3.5 font-semibold text-slate-900">{u.full_name}</td>
                  <td className="px-5 py-3.5 text-slate-600">{u.email}</td>
                  <td className="px-5 py-3.5"><StatusBadge value={u.role} /></td>
                  <td className="px-5 py-3.5">
                    <StatusBadge value={u.is_active ? "ACTIVE" : "CANCELLED"} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {activeTab === "reports" && (
        <div className="space-y-3">
          {reports.map((r) => (
            <div
              key={r.id}
              className="bg-white rounded-2xl border border-slate-200 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
            >
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <StatusBadge value={r.status} />
                  <h3 className="font-bold text-slate-900">{r.subject}</h3>
                </div>
                <p className="text-sm text-slate-600">{r.description}</p>
                <p className="text-xs text-slate-400">
                  Business: {r.business_name || "General"} • Reporter: {r.reporter_email || "Anonymous"}
                </p>
              </div>
              <div className="flex gap-2 shrink-0">
                <button
                  onClick={() => resolveReport(r.id, "RESOLVED")}
                  className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold"
                >
                  Resolve
                </button>
                <button
                  onClick={() => resolveReport(r.id, "DISMISSED")}
                  className="px-3.5 py-2 rounded-xl border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-700"
                >
                  Dismiss
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
