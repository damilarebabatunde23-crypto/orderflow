import React, { useEffect, useState } from "react";
import { CreditCard, Link2 } from "lucide-react";
import { api, formatCurrency } from "../lib/api";
import { StatusBadge } from "../components/StatusBadge";

export function PaymentsPage() {
  const [payments, setPayments] = useState([]);
  const [orders, setOrders] = useState([]);
  const [selectedOrderId, setSelectedOrderId] = useState("");
  const [provider, setProvider] = useState("stripe");
  const [gatewayResult, setGatewayResult] = useState(null);

  const load = async () => {
    const [pRes, oRes] = await Promise.all([api.get("/payments/"), api.get("/orders/")]);
    setPayments(pRes.data.results || pRes.data);
    setOrders((oRes.data.results || oRes.data).filter((o) => Number(o.balance_due) > 0));
  };

  useEffect(() => {
    load();
  }, []);

  const handleInitGateway = async (e) => {
    e.preventDefault();
    if (!selectedOrderId) return;
    const { data } = await api.post("/payments/initialize-gateway/", {
      order: selectedOrderId,
      provider,
    });
    setGatewayResult(data);
    load();
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Payments & Gateways</h1>
        <p className="text-sm text-slate-500">
          Monitor received payments, outstanding balances, and generate Stripe/Paystack checkout links.
        </p>
      </div>

      {/* Payment Gateway Link Generator */}
      <div className="bg-white rounded-2xl border border-slate-200/80 p-5 space-y-4">
        <div className="flex items-center gap-2">
          <Link2 className="h-4 w-4 text-purple-700" />
          <h2 className="text-base font-semibold text-slate-900">Generate Payment Checkout Link</h2>
        </div>
        <form onSubmit={handleInitGateway} className="grid grid-cols-1 md:grid-cols-4 gap-3">
          <select
            required
            value={selectedOrderId}
            onChange={(e) => setSelectedOrderId(e.target.value)}
            className="md:col-span-2 px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm bg-white"
          >
            <option value="">Select unpaid / partial order...</option>
            {orders.map((o) => (
              <option key={o.id} value={o.id}>
                {o.order_number} — {o.customer_name} (Due: {formatCurrency(o.balance_due)})
              </option>
            ))}
          </select>
          <select
            value={provider}
            onChange={(e) => setProvider(e.target.value)}
            className="px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm bg-white"
          >
            <option value="stripe">Stripe Checkout</option>
            <option value="paystack">Paystack</option>
            <option value="manual">Manual Bank Transfer</option>
          </select>
          <button
            type="submit"
            className="px-4 py-2.5 rounded-xl bg-purple-700 hover:bg-purple-800 text-white text-sm font-semibold"
          >
            Initialize Payment
          </button>
        </form>
        {gatewayResult && (
          <div className="p-3.5 rounded-xl bg-purple-50 border border-purple-200 text-xs text-purple-900 space-y-1">
            <p className="font-semibold">{gatewayResult.message}</p>
            <p>Reference: {gatewayResult.payment?.provider_reference}</p>
            {gatewayResult.checkout_url && (
              <p className="break-all">Checkout URL: {gatewayResult.checkout_url}</p>
            )}
          </div>
        )}
      </div>

      {/* Payments Ledger */}
      <div className="bg-white rounded-2xl border border-slate-200/80 overflow-hidden shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50/80 text-xs text-slate-500 uppercase">
              <tr>
                <th className="px-5 py-3.5 font-medium">Order</th>
                <th className="px-5 py-3.5 font-medium">Customer</th>
                <th className="px-5 py-3.5 font-medium">Method</th>
                <th className="px-5 py-3.5 font-medium">Reference</th>
                <th className="px-5 py-3.5 font-medium">Status</th>
                <th className="px-5 py-3.5 font-medium text-right">Amount</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {payments.map((p) => (
                <tr key={p.id} className="hover:bg-slate-50/70">
                  <td className="px-5 py-3.5 font-semibold text-slate-900">{p.order_number}</td>
                  <td className="px-5 py-3.5 text-slate-700">{p.customer_name}</td>
                  <td className="px-5 py-3.5">
                    <span className="inline-flex items-center gap-1 text-xs font-medium text-slate-700">
                      <CreditCard className="h-3.5 w-3.5 text-purple-600" />
                      {p.method}
                    </span>
                  </td>
                  <td className="px-5 py-3.5 text-xs text-slate-500 font-mono">
                    {p.provider_reference || "—"}
                  </td>
                  <td className="px-5 py-3.5"><StatusBadge value={p.status} /></td>
                  <td className="px-5 py-3.5 text-right font-bold text-slate-900">
                    {formatCurrency(p.amount)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
