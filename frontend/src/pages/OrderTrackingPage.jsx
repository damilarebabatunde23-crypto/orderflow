import React, { useEffect, useState } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import {
  CheckCircle2,
  Clock,
  CreditCard,
  FileText,
  MessageCircle,
  Package,
  Search,
  Store,
  Truck,
} from "lucide-react";
import { api, formatCurrency } from "../lib/api";
import { StatusBadge } from "../components/StatusBadge";

const STEPS = [
  { key: "PENDING", label: "Order Placed" },
  { key: "CONFIRMED", label: "Confirmed" },
  { key: "PROCESSING", label: "Packing" },
  { key: "SHIPPED", label: "Shipped" },
  { key: "DELIVERED", label: "Delivered" },
];

export function OrderTrackingPage() {
  const { orderNumber } = useParams();
  const [searchParams] = useSearchParams();
  const [query, setQuery] = useState(orderNumber || "");
  const [order, setOrder] = useState(null);
  const [loading, setLoading] = useState(Boolean(orderNumber));
  const [error, setError] = useState("");
  const [payNotice, setPayNotice] = useState("");

  const fetchOrder = async (num) => {
    if (!num?.trim()) return;
    setLoading(true);
    setError("");
    try {
      const { data } = await api.get(`/track/${encodeURIComponent(num.trim())}/`);
      setOrder(data);
    } catch {
      setOrder(null);
      setError(`We couldn't find an order with number "${num}". Please check and try again.`);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const ref = searchParams.get("reference") || searchParams.get("trxref");
    if (ref) {
      api
        .get(`/payments/verify-paystack/?reference=${encodeURIComponent(ref)}`)
        .then(() => {
          setPayNotice("Payment verified via Paystack! Your order is now marked Paid.");
          if (orderNumber) fetchOrder(orderNumber);
        })
        .catch(() => {
          if (orderNumber) fetchOrder(orderNumber);
        });
    } else if (orderNumber) {
      fetchOrder(orderNumber);
    }
  }, [orderNumber, searchParams]);

  const handlePayBalance = async () => {
    if (!order) return;
    setPayNotice("");
    try {
      const { data } = await api.post("/payments/public-paystack-init/", {
        order_number: order.order_number,
      });
      if (data.is_live && data.checkout_url) {
        window.location.href = data.checkout_url;
      } else {
        setPayNotice(data.message || "Configure PAYSTACK_SECRET_KEY in backend .env for live checkout.");
      }
    } catch (err) {
      setPayNotice(err.response?.data?.detail || "Could not initialize Paystack checkout.");
    }
  };

  const activeStepIndex = (() => {
    if (!order) return -1;
    if (order.status === "COMPLETED") return 4;
    if (order.status === "CANCELLED") return -1;
    return STEPS.findIndex((s) => s.key === order.status);
  })();

  const handleSearch = (e) => {
    e.preventDefault();
    fetchOrder(query);
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      <header className="bg-white border-b border-slate-200/80">
        <div className="max-w-3xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <img
              src="/orderflow-icon.png"
              alt="OrderFlow"
              className="h-9 w-9 rounded-xl object-contain shadow-xs"
            />
            <div>
              <p className="font-bold text-slate-900 leading-tight">OrderFlow Tracking</p>
              <p className="text-[11px] text-slate-500">Live order & delivery status</p>
            </div>
          </div>
          {order?.business_slug && (
            <Link
              to={`/store/${order.business_slug}`}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-purple-700 hover:text-purple-800"
            >
              <Store className="h-3.5 w-3.5" />
              Back to {order.business_name}
            </Link>
          )}
        </div>
      </header>

      <main className="flex-1 max-w-3xl w-full mx-auto px-4 sm:px-6 py-8 space-y-6">
        {/* Search Box */}
        <form onSubmit={handleSearch} className="bg-white rounded-2xl border border-slate-200 p-4 flex gap-2 shadow-xs">
          <div className="relative flex-1">
            <Search className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Enter your Order # (e.g. OF-202612-A1B2C3)"
              className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-200 text-sm outline-none focus:border-purple-600"
            />
          </div>
          <button
            type="submit"
            className="px-5 py-2.5 rounded-xl bg-purple-700 hover:bg-purple-800 text-white text-sm font-semibold transition"
          >
            Track
          </button>
        </form>

        {loading && (
          <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center text-sm text-slate-500">
            Looking up your order...
          </div>
        )}

        {error && (
          <div className="bg-rose-50 border border-rose-200 rounded-2xl p-5 text-sm text-rose-700">
            {error}
          </div>
        )}

        {order && !loading && (
          <div className="space-y-5">
            {/* Header Summary */}
            <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-5 shadow-xs">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100">
                <div>
                  <p className="text-xs font-semibold text-purple-700 uppercase">
                    {order.business_name}
                  </p>
                  <h1 className="text-xl font-bold text-slate-900 mt-0.5">
                    Order {order.order_number}
                  </h1>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Hi {order.customer_first_name} • Placed on{" "}
                    {new Date(order.created_at).toLocaleDateString()}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <StatusBadge value={order.status} />
                  <StatusBadge value={order.payment_status} />
                </div>
              </div>

              {/* Progress Stepper */}
              {order.status === "CANCELLED" ? (
                <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-sm text-rose-700 font-medium">
                  This order was cancelled. Please contact {order.business_name} if you have questions.
                </div>
              ) : (
                <div className="grid grid-cols-5 gap-2 pt-2">
                  {STEPS.map((step, idx) => {
                    const reached = idx <= activeStepIndex;
                    return (
                      <div key={step.key} className="flex flex-col items-center text-center">
                        <div
                          className={`h-8 w-8 rounded-full flex items-center justify-center text-xs font-bold transition ${
                            reached
                              ? "bg-purple-700 text-white shadow-sm shadow-purple-200"
                              : "bg-slate-100 text-slate-400"
                          }`}
                        >
                          {reached ? <CheckCircle2 className="h-4 w-4" /> : idx + 1}
                        </div>
                        <span
                          className={`mt-1.5 text-[11px] font-medium ${
                            reached ? "text-purple-900" : "text-slate-400"
                          }`}
                        >
                          {step.label}
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Courier & Tracking */}
              {(order.courier_name || order.tracking_number || order.estimated_delivery_date) && (
                <div className="p-4 rounded-xl bg-purple-50/70 border border-purple-100 flex flex-wrap gap-6 text-sm">
                  {order.courier_name && (
                    <div className="flex items-center gap-2">
                      <Truck className="h-4 w-4 text-purple-700" />
                      <span>
                        <strong className="text-slate-700">Courier:</strong> {order.courier_name}
                      </span>
                    </div>
                  )}
                  {order.tracking_number && (
                    <div>
                      <strong className="text-slate-700">Tracking #:</strong>{" "}
                      <span className="font-mono text-purple-800">{order.tracking_number}</span>
                    </div>
                  )}
                  {order.estimated_delivery_date && (
                    <div className="flex items-center gap-1.5">
                      <Clock className="h-4 w-4 text-purple-700" />
                      <span>Est. {order.estimated_delivery_date}</span>
                    </div>
                  )}
                </div>
              )}

              {/* Actions */}
              {payNotice && (
                <div className="p-3 rounded-xl bg-sky-50 border border-sky-200 text-xs font-medium text-sky-900">
                  {payNotice}
                </div>
              )}
              <div className="flex flex-wrap gap-2.5">
                {Number(order.balance_due) > 0 && order.status !== "CANCELLED" && (
                  <button
                    onClick={handlePayBalance}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-semibold"
                  >
                    <CreditCard className="h-3.5 w-3.5" />
                    Pay {formatCurrency(order.balance_due, order.currency)} with Paystack
                  </button>
                )}
                <a
                  href={`/api/track/${encodeURIComponent(order.order_number)}/receipt/`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold"
                >
                  <FileText className="h-3.5 w-3.5" />
                  Download PDF Receipt
                </a>
                {order.business_whatsapp && (
                  <a
                    href={`https://wa.me/${order.business_whatsapp.replace(/\D/g, "")}?text=${encodeURIComponent(
                      `Hi ${order.business_name}, I have a question about my order ${order.order_number}.`
                    )}`}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold"
                  >
                    <MessageCircle className="h-3.5 w-3.5" />
                    Message Seller on WhatsApp
                  </a>
                )}
              </div>
            </div>

            {/* Items & Totals */}
            <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-xs">
              <div className="px-6 py-3.5 bg-slate-50 border-b border-slate-100 flex items-center gap-2 text-xs font-bold text-slate-600 uppercase">
                <Package className="h-4 w-4 text-purple-700" />
                Items Ordered
              </div>
              <div className="divide-y divide-slate-100">
                {order.items?.map((item) => (
                  <div key={item.id} className="px-6 py-3.5 flex justify-between text-sm">
                    <div>
                      <p className="font-semibold text-slate-900">
                        {item.quantity}x {item.product_name}
                      </p>
                      {item.variation_name && (
                        <p className="text-xs text-slate-500">{item.variation_name}</p>
                      )}
                    </div>
                    <span className="font-semibold text-slate-900">
                      {formatCurrency(item.line_total, order.currency)}
                    </span>
                  </div>
                ))}
              </div>
              <div className="px-6 py-4 bg-slate-50/70 border-t border-slate-100 space-y-1 text-sm">
                <div className="flex justify-between text-slate-600">
                  <span>Subtotal</span>
                  <span>{formatCurrency(order.subtotal, order.currency)}</span>
                </div>
                {Number(order.discount_total) > 0 && (
                  <div className="flex justify-between text-emerald-700">
                    <span>Discount {order.promo_code ? `(${order.promo_code})` : ""}</span>
                    <span>-{formatCurrency(order.discount_total, order.currency)}</span>
                  </div>
                )}
                {Number(order.tax_amount) > 0 && (
                  <div className="flex justify-between text-slate-600">
                    <span>Tax / VAT</span>
                    <span>{formatCurrency(order.tax_amount, order.currency)}</span>
                  </div>
                )}
                <div className="flex justify-between text-slate-600">
                  <span>Delivery</span>
                  <span>{formatCurrency(order.delivery_fee, order.currency)}</span>
                </div>
                <div className="flex justify-between font-bold text-slate-900 pt-1.5 border-t border-slate-200">
                  <span>Total</span>
                  <span>{formatCurrency(order.total_amount, order.currency)}</span>
                </div>
                <div className="flex justify-between text-xs text-slate-500">
                  <span>Paid: {formatCurrency(order.amount_paid, order.currency)}</span>
                  <span>Balance Due: {formatCurrency(order.balance_due, order.currency)}</span>
                </div>
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
