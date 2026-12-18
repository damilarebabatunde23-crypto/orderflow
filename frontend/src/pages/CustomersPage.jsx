import React, { useEffect, useState } from "react";
import { BellRing, Plus, Search, User, X } from "lucide-react";
import { api, formatCurrency } from "../lib/api";
import { StatusBadge } from "../components/StatusBadge";

export function CustomersPage() {
  const [customers, setCustomers] = useState([]);
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState(null);
  const [history, setHistory] = useState([]);
  const [showAdd, setShowAdd] = useState(false);
  const [form, setForm] = useState({
    full_name: "",
    phone: "",
    email: "",
    whatsapp_number: "",
    instagram_handle: "",
    shipping_address: "",
  });

  const loadCustomers = async () => {
    const { data } = await api.get("/customers/", { params: search ? { search } : {} });
    setCustomers(data.results || data);
  };

  useEffect(() => {
    loadCustomers();
  }, [search]);

  const openHistory = async (customer) => {
    setSelected(customer);
    const { data } = await api.get(`/customers/${customer.id}/orders/`);
    setHistory(data);
  };

  const handleCreate = async (e) => {
    e.preventDefault();
    await api.post("/customers/", form);
    setShowAdd(false);
    setForm({
      full_name: "",
      phone: "",
      email: "",
      whatsapp_number: "",
      instagram_handle: "",
      shipping_address: "",
    });
    loadCustomers();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Customers</h1>
          <p className="text-sm text-slate-500">
            Track customer profiles, purchase frequency, order history, and outstanding balances.
          </p>
        </div>
        <button
          onClick={() => setShowAdd(true)}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-purple-700 hover:bg-purple-800 text-white text-sm font-semibold shadow-sm shadow-purple-200"
        >
          <Plus className="h-4 w-4" />
          Add Customer
        </button>
      </div>

      <div className="relative max-w-md">
        <Search className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search by name, phone, email, or Instagram..."
          className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-white border border-slate-200 text-sm outline-none focus:border-purple-600"
        />
      </div>

      <div className="bg-white rounded-2xl border border-slate-200/80 overflow-hidden shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50/80 text-xs text-slate-500 uppercase">
              <tr>
                <th className="px-5 py-3.5 font-medium">Customer</th>
                <th className="px-5 py-3.5 font-medium">Contact & Social</th>
                <th className="px-5 py-3.5 font-medium">Segment</th>
                <th className="px-5 py-3.5 font-medium text-right">Orders</th>
                <th className="px-5 py-3.5 font-medium text-right">Total Spent</th>
                <th className="px-5 py-3.5 font-medium text-right">Outstanding</th>
                <th className="px-5 py-3.5 font-medium text-right">History</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {customers.map((c) => (
                <tr key={c.id} className="hover:bg-purple-50/30 transition">
                  <td className="px-5 py-3.5">
                    <div className="flex items-center gap-3">
                      <div className="h-9 w-9 rounded-full bg-purple-100 text-purple-800 font-semibold text-xs flex items-center justify-center">
                        <User className="h-4 w-4" />
                      </div>
                      <div>
                        <p className="font-semibold text-slate-900">{c.full_name}</p>
                        <p className="text-xs text-slate-500">{c.email || "No email"}</p>
                      </div>
                    </div>
                  </td>
                  <td className="px-5 py-3.5 text-xs text-slate-600">
                    <p>{c.phone}</p>
                    {c.instagram_handle && (
                      <p className="text-purple-700 font-medium">{c.instagram_handle}</p>
                    )}
                  </td>
                  <td className="px-5 py-3.5">
                    <span className="px-2.5 py-0.5 rounded-full text-xs font-medium bg-purple-50 text-purple-700">
                      {c.purchase_frequency_label}
                    </span>
                  </td>
                  <td className="px-5 py-3.5 text-right font-semibold text-slate-800">
                    {c.total_orders}
                  </td>
                  <td className="px-5 py-3.5 text-right font-semibold text-slate-900">
                    {formatCurrency(c.total_spent)}
                  </td>
                  <td className="px-5 py-3.5 text-right">
                    <span
                      className={`font-semibold ${
                        Number(c.outstanding_balance) > 0 ? "text-rose-600" : "text-emerald-700"
                      }`}
                    >
                      {formatCurrency(c.outstanding_balance)}
                    </span>
                  </td>
                  <td className="px-5 py-3.5 text-right">
                    <div className="inline-flex items-center gap-1.5">
                      {Number(c.outstanding_balance) > 0 && (
                        <a
                          href={`https://wa.me/${(c.whatsapp_number || c.phone || "").replace(/\D/g, "")}?text=${encodeURIComponent(
                            `Hi ${c.full_name}, friendly reminder that you have an outstanding balance of ${formatCurrency(
                              c.outstanding_balance
                            )} on your recent order. Let us know if you need payment details!`
                          )}`}
                          target="_blank"
                          rel="noreferrer"
                          title="Send WhatsApp Payment Reminder"
                          className="p-1.5 rounded-lg bg-amber-50 text-amber-700 hover:bg-amber-100 transition"
                        >
                          <BellRing className="h-3.5 w-3.5" />
                        </a>
                      )}
                      <button
                        onClick={() => openHistory(c)}
                        className="px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-purple-100 hover:text-purple-800 text-xs font-semibold transition"
                      >
                        Orders
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Order History Modal */}
      {selected && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-2xl w-full max-h-[85vh] overflow-y-auto p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h2 className="text-lg font-bold text-slate-900">{selected.full_name}</h2>
                <p className="text-xs text-slate-500">
                  {selected.phone} • {selected.shipping_address || "No address"}
                </p>
              </div>
              <button onClick={() => setSelected(null)}>
                <X className="h-5 w-5 text-slate-400" />
              </button>
            </div>
            {history.length === 0 ? (
              <p className="text-sm text-slate-500 py-6 text-center">No orders yet.</p>
            ) : (
              <div className="space-y-3">
                {history.map((o) => (
                  <div
                    key={o.id}
                    className="p-4 rounded-xl border border-slate-200 flex items-center justify-between"
                  >
                    <div>
                      <p className="font-semibold text-slate-900">{o.order_number}</p>
                      <p className="text-xs text-slate-500">
                        {new Date(o.created_at).toLocaleDateString()} • {o.items?.length || 0} item(s)
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <StatusBadge value={o.channel} />
                      <StatusBadge value={o.status} />
                      <StatusBadge value={o.payment_status} />
                      <span className="font-bold text-slate-900 ml-2">
                        {formatCurrency(o.total_amount)}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Add Customer Modal */}
      {showAdd && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-slate-900">Add Customer</h2>
              <button onClick={() => setShowAdd(false)}>
                <X className="h-5 w-5 text-slate-400" />
              </button>
            </div>
            <form onSubmit={handleCreate} className="space-y-3">
              <input
                required
                placeholder="Full Name"
                value={form.full_name}
                onChange={(e) => setForm({ ...form, full_name: e.target.value })}
                className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm"
              />
              <input
                required
                placeholder="Phone Number"
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm"
              />
              <input
                type="email"
                placeholder="Email"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm"
              />
              <input
                placeholder="Instagram Handle (@username)"
                value={form.instagram_handle}
                onChange={(e) => setForm({ ...form, instagram_handle: e.target.value })}
                className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm"
              />
              <textarea
                rows={2}
                placeholder="Shipping Address"
                value={form.shipping_address}
                onChange={(e) => setForm({ ...form, shipping_address: e.target.value })}
                className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm"
              />
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowAdd(false)}
                  className="px-4 py-2 rounded-xl border border-slate-200 text-sm"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-purple-700 text-white text-sm font-semibold"
                >
                  Save Customer
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
