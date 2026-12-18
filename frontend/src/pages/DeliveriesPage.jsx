import React, { useEffect, useState } from "react";
import { CheckCircle2, FileText, MapPin, PackageCheck, Truck } from "lucide-react";
import { api, downloadBlob, formatCurrency } from "../lib/api";
import { StatusBadge } from "../components/StatusBadge";

export function DeliveriesPage() {
  const [deliveries, setDeliveries] = useState([]);
  const [drafts, setDrafts] = useState({});
  const [savingId, setSavingId] = useState(null);

  const load = async () => {
    const { data } = await api.get("/orders/deliveries/");
    setDeliveries(data);
    const nextDrafts = {};
    for (const o of data) {
      nextDrafts[o.id] = {
        courier_name: o.courier_name || "",
        tracking_number: o.tracking_number || "",
        estimated_delivery_date: o.estimated_delivery_date || "",
      };
    }
    setDrafts(nextDrafts);
  };

  useEffect(() => {
    load();
  }, []);

  const updateDraft = (id, field, val) => {
    setDrafts((prev) => ({
      ...prev,
      [id]: { ...prev[id], [field]: val },
    }));
  };

  const handleDispatch = async (order, markShipped) => {
    setSavingId(order.id);
    try {
      await api.patch(`/orders/${order.id}/update-delivery/`, {
        ...drafts[order.id],
        mark_shipped: markShipped,
      });
      await load();
    } finally {
      setSavingId(null);
    }
  };

  const handleMarkDelivered = async (orderId) => {
    await api.patch(`/orders/${orderId}/update-status/`, {
      status: "DELIVERED",
      note: "Marked delivered from dispatch board",
    });
    load();
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Delivery & Courier Dispatch</h1>
        <p className="text-sm text-slate-500">
          Assign couriers, enter tracking numbers, print packing slips, and mark orders shipped in one click.
        </p>
      </div>

      {deliveries.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center text-slate-500">
          <PackageCheck className="h-10 w-10 text-emerald-500 mx-auto mb-2" />
          <p className="font-semibold text-slate-800">All caught up!</p>
          <p className="text-sm">No pending or in-transit deliveries right now.</p>
        </div>
      ) : (
        <div className="space-y-4">
          {deliveries.map((order) => {
            const d = drafts[order.id] || {};
            return (
              <div
                key={order.id}
                className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-xs space-y-4"
              >
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pb-3 border-b border-slate-100">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-slate-900">{order.order_number}</span>
                      <StatusBadge value={order.status} />
                      <StatusBadge value={order.payment_status} />
                    </div>
                    <p className="text-sm font-medium text-slate-800 mt-1">
                      {order.customer_name} • {order.customer_phone}
                    </p>
                    <p className="text-xs text-slate-500 flex items-center gap-1 mt-0.5">
                      <MapPin className="h-3.5 w-3.5 text-purple-600" />
                      {order.delivery_address || "No delivery address set"}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      onClick={() =>
                        downloadBlob(
                          `/orders/${order.id}/packing-slip/`,
                          `packing-slip-${order.order_number}.pdf`
                        )
                      }
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 hover:border-purple-400 text-xs font-semibold text-slate-700"
                    >
                      <FileText className="h-3.5 w-3.5 text-purple-700" />
                      Packing Slip PDF
                    </button>
                    {order.status === "SHIPPED" ? (
                      <button
                        onClick={() => handleMarkDelivered(order.id)}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Mark Delivered
                      </button>
                    ) : (
                      <button
                        disabled={savingId === order.id}
                        onClick={() => handleDispatch(order, true)}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-purple-700 hover:bg-purple-800 text-white text-xs font-semibold"
                      >
                        <Truck className="h-3.5 w-3.5" />
                        {savingId === order.id ? "Updating..." : "Mark Shipped"}
                      </button>
                    )}
                  </div>
                </div>

                {/* Courier & Tracking Inline Form */}
                <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 items-end">
                  <div>
                    <label className="block text-[11px] font-medium text-slate-500 mb-1">
                      Courier / Rider
                    </label>
                    <input
                      placeholder="e.g. DHL, UPS, Local Rider"
                      value={d.courier_name || ""}
                      onChange={(e) => updateDraft(order.id, "courier_name", e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-slate-500 mb-1">
                      Tracking Number
                    </label>
                    <input
                      placeholder="TRK-123456"
                      value={d.tracking_number || ""}
                      onChange={(e) => updateDraft(order.id, "tracking_number", e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-slate-500 mb-1">
                      Est. Delivery Date
                    </label>
                    <input
                      type="date"
                      value={d.estimated_delivery_date || ""}
                      onChange={(e) =>
                        updateDraft(order.id, "estimated_delivery_date", e.target.value)
                      }
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs"
                    />
                  </div>
                  <button
                    disabled={savingId === order.id}
                    onClick={() => handleDispatch(order, false)}
                    className="px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-semibold"
                  >
                    Save Tracking
                  </button>
                </div>

                <div className="text-xs text-slate-500 flex flex-wrap gap-3">
                  <span>
                    <strong>Items:</strong>{" "}
                    {order.items?.map((i) => `${i.quantity}x ${i.product_name}`).join(", ")}
                  </span>
                  <span>•</span>
                  <span>
                    <strong>Total:</strong> {formatCurrency(order.total_amount, order.currency)}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
