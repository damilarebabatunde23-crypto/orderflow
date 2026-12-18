import React, { useEffect, useState } from "react";
import { Percent, Plus, Tag, Trash2, X } from "lucide-react";
import { api, formatCurrency } from "../lib/api";
import { StatusBadge } from "../components/StatusBadge";

export function PromoCodesPage() {
  const [promos, setPromos] = useState([]);
  const [showModal, setShowModal] = useState(false);
  const [form, setForm] = useState({
    code: "",
    description: "",
    discount_type: "PERCENTAGE",
    discount_value: "10",
    min_order_amount: "0",
    max_uses: "",
    expires_at: "",
  });

  const load = async () => {
    const { data } = await api.get("/promo-codes/");
    setPromos(data.results || data);
  };

  useEffect(() => {
    load();
  }, []);

  const handleCreate = async (e) => {
    e.preventDefault();
    await api.post("/promo-codes/", {
      code: form.code.trim().toUpperCase(),
      description: form.description,
      discount_type: form.discount_type,
      discount_value: Number(form.discount_value),
      min_order_amount: Number(form.min_order_amount || 0),
      max_uses: form.max_uses ? Number(form.max_uses) : null,
      expires_at: form.expires_at ? new Date(form.expires_at).toISOString() : null,
      is_active: true,
    });
    setShowModal(false);
    setForm({
      code: "",
      description: "",
      discount_type: "PERCENTAGE",
      discount_value: "10",
      min_order_amount: "0",
      max_uses: "",
      expires_at: "",
    });
    load();
  };

  const toggleActive = async (promo) => {
    await api.patch(`/promo-codes/${promo.id}/`, { is_active: !promo.is_active });
    load();
  };

  const handleDelete = async (id) => {
    if (!window.confirm("Delete this promo code?")) return;
    await api.delete(`/promo-codes/${id}/`);
    load();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Promo & Coupon Codes</h1>
          <p className="text-sm text-slate-500">
            Create campaign codes for Instagram stories, WhatsApp broadcasts, and storefront checkout.
          </p>
        </div>
        <button
          onClick={() => setShowModal(true)}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-purple-700 hover:bg-purple-800 text-white text-sm font-semibold shadow-sm shadow-purple-200"
        >
          <Plus className="h-4 w-4" />
          New Promo Code
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {promos.map((p) => (
          <div
            key={p.id}
            className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-xs flex flex-col justify-between space-y-4"
          >
            <div>
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-purple-50 text-purple-800 font-mono font-bold text-sm border border-purple-200/70">
                  <Tag className="h-3.5 w-3.5" />
                  {p.code}
                </span>
                <StatusBadge value={p.is_active ? "ACTIVE" : "DISCONNECTED"} />
              </div>
              <p className="text-lg font-bold text-slate-900 mt-3">
                {p.discount_type === "PERCENTAGE"
                  ? `${p.discount_value}% OFF`
                  : `${formatCurrency(p.discount_value)} OFF`}
              </p>
              <p className="text-xs text-slate-500 mt-1">
                {p.description || "Applicable at online checkout and manual orders."}
              </p>
              <div className="mt-3 flex flex-wrap gap-3 text-xs text-slate-600">
                <span>Min spend: {formatCurrency(p.min_order_amount)}</span>
                <span>
                  Uses: {p.uses_count}
                  {p.max_uses ? ` / ${p.max_uses}` : " (unlimited)"}
                </span>
              </div>
            </div>

            <div className="pt-3 border-t border-slate-100 flex items-center justify-between">
              <button
                onClick={() => toggleActive(p)}
                className="text-xs font-semibold text-purple-700 hover:underline"
              >
                {p.is_active ? "Deactivate" : "Activate"}
              </button>
              <button
                onClick={() => handleDelete(p.id)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          </div>
        ))}
      </div>

      {showModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 space-y-4 shadow-xl">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Percent className="h-4 w-4 text-purple-700" />
                <h2 className="text-lg font-bold text-slate-900">Create Promo Code</h2>
              </div>
              <button onClick={() => setShowModal(false)}>
                <X className="h-5 w-5 text-slate-400" />
              </button>
            </div>

            <form onSubmit={handleCreate} className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Code *</label>
                <input
                  required
                  placeholder="e.g. IG15"
                  value={form.code}
                  onChange={(e) => setForm({ ...form, code: e.target.value.toUpperCase() })}
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm font-mono uppercase"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Description</label>
                <input
                  placeholder="Instagram flash sale"
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Type</label>
                  <select
                    value={form.discount_type}
                    onChange={(e) => setForm({ ...form, discount_type: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm bg-white"
                  >
                    <option value="PERCENTAGE">Percentage (%)</option>
                    <option value="FIXED">Fixed Amount</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Value *</label>
                  <input
                    type="number"
                    step="0.01"
                    required
                    value={form.discount_value}
                    onChange={(e) => setForm({ ...form, discount_value: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Min Order</label>
                  <input
                    type="number"
                    step="0.01"
                    value={form.min_order_amount}
                    onChange={(e) => setForm({ ...form, min_order_amount: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Max Uses</label>
                  <input
                    type="number"
                    placeholder="Unlimited"
                    value={form.max_uses}
                    onChange={(e) => setForm({ ...form, max_uses: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Expiry Date (Optional)</label>
                <input
                  type="date"
                  value={form.expires_at}
                  onChange={(e) => setForm({ ...form, expires_at: e.target.value })}
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="px-4 py-2 rounded-xl border border-slate-200 text-sm"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-purple-700 text-white text-sm font-semibold"
                >
                  Create Promo
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
