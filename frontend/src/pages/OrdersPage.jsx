import React, { useEffect, useState } from "react";
import {
  BellRing,
  Check,
  Copy,
  CreditCard,
  FileText,
  MessageCircle,
  Plus,
  Search,
  Sparkles,
  Truck,
  X,
} from "lucide-react";
import { api, downloadBlob, formatCurrency } from "../lib/api";
import { StatusBadge } from "../components/StatusBadge";

const ORDER_STATUSES = [
  "PENDING",
  "CONFIRMED",
  "PROCESSING",
  "SHIPPED",
  "DELIVERED",
  "COMPLETED",
  "CANCELLED",
];

const CHANNELS = ["WHATSAPP", "INSTAGRAM", "STOREFRONT", "FACEBOOK", "TIKTOK", "MANUAL"];

export function OrdersPage() {
  const [orders, setOrders] = useState([]);
  const [products, setProducts] = useState([]);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [channelFilter, setChannelFilter] = useState("");
  const [selectedOrder, setSelectedOrder] = useState(null);
  const [showCreate, setShowCreate] = useState(false);
  const [waFeedback, setWaFeedback] = useState(null);
  const [copiedTrack, setCopiedTrack] = useState(false);
  const [dmText, setDmText] = useState("");
  const [showDmParser, setShowDmParser] = useState(false);

  const [newOrder, setNewOrder] = useState({
    customer_name: "",
    customer_phone: "",
    channel: "WHATSAPP",
    promo_code: "",
    delivery_address: "",
    delivery_fee: "5.00",
    notes: "",
    items: [{ product: "", quantity: 1 }],
  });

  const [paymentAmount, setPaymentAmount] = useState("");
  const [paymentMethod, setPaymentMethod] = useState("BANK_TRANSFER");

  const loadOrders = async () => {
    const params = {};
    if (search) params.search = search;
    if (statusFilter) params.status = statusFilter;
    if (channelFilter) params.channel = channelFilter;
    const { data } = await api.get("/orders/", { params });
    setOrders(data.results || data);
  };

  useEffect(() => {
    loadOrders();
  }, [search, statusFilter, channelFilter]);

  useEffect(() => {
    api.get("/products/").then((res) => setProducts(res.data.results || res.data));
  }, []);

  const parseDmMessage = () => {
    if (!dmText.trim()) return;
    const text = dmText.trim();
    const lines = text.split(/\n+/).map((l) => l.trim()).filter(Boolean);

    // Extract phone number
    const phoneMatch = text.match(/(\+?\d[\d\s\-()]{7,18}\d)/);
    const extractedPhone = phoneMatch ? phoneMatch[1].replace(/\s+/g, "") : "";

    // Extract name (look for "Name:" or first short line without digits)
    const nameLabelMatch = text.match(/name\s*[:\-]\s*([^\n,]+)/i);
    let extractedName = nameLabelMatch ? nameLabelMatch[1].trim() : "";
    if (!extractedName) {
      const candidate = lines.find((l) => !/\d{4,}/.test(l) && l.length <= 40 && !/address|deliver|order|hi|hello/i.test(l));
      if (candidate) extractedName = candidate;
    }

    // Extract address
    const addrMatch = text.match(/(?:address|deliver(?:y)?(?:\s+to)?|ship\s+to)\s*[:\-]?\s*([^\n]+)/i);
    const extractedAddr = addrMatch ? addrMatch[1].trim() : "";

    // Match products mentioned in the DM
    const matchedItems = [];
    for (const p of products) {
      const words = p.name.toLowerCase().split(/\s+/).filter((w) => w.length >= 4);
      const hit = words.some((w) => text.toLowerCase().includes(w));
      if (hit) {
        const qtyMatch = text.match(new RegExp(`(\\d+)\\s*x?\\s*[^\\n]*${words[0]}`, "i"));
        matchedItems.push({ product: p.id, quantity: qtyMatch ? Number(qtyMatch[1]) : 1 });
      }
    }

    setNewOrder((prev) => ({
      ...prev,
      customer_name: extractedName || prev.customer_name,
      customer_phone: extractedPhone || prev.customer_phone,
      delivery_address: extractedAddr || prev.delivery_address,
      items: matchedItems.length ? matchedItems : prev.items,
      notes: prev.notes || `Parsed from DM`,
    }));
    setShowDmParser(false);
  };

  const handleCreateOrder = async (e) => {
    e.preventDefault();
    const validItems = newOrder.items.filter((i) => i.product);
    if (!validItems.length) return;
    await api.post("/orders/", {
      ...newOrder,
      delivery_fee: Number(newOrder.delivery_fee || 0),
      items: validItems.map((i) => ({ product: i.product, quantity: Number(i.quantity) })),
    });
    setShowCreate(false);
    setNewOrder({
      customer_name: "",
      customer_phone: "",
      channel: "WHATSAPP",
      delivery_address: "",
      delivery_fee: "5.00",
      notes: "",
      items: [{ product: "", quantity: 1 }],
    });
    loadOrders();
  };

  const handleStatusChange = async (orderId, nextStatus) => {
    const { data } = await api.patch(`/orders/${orderId}/update-status/`, { status: nextStatus });
    setSelectedOrder(data);
    loadOrders();
  };

  const handleRecordPayment = async (e) => {
    e.preventDefault();
    if (!selectedOrder || !paymentAmount) return;
    await api.post("/payments/", {
      order: selectedOrder.id,
      amount: Number(paymentAmount),
      method: paymentMethod,
      status: "COMPLETED",
    });
    const { data } = await api.get(`/orders/${selectedOrder.id}/`);
    setSelectedOrder(data);
    setPaymentAmount("");
    loadOrders();
  };

  const handleWhatsAppConfirm = async (order) => {
    const { data } = await api.post("/integrations/send-order-confirmation/", {
      order: order.id,
    });
    setWaFeedback(data);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Order Management</h1>
          <p className="text-sm text-slate-500">
            Track manual WhatsApp/Instagram orders and online storefront purchases.
          </p>
        </div>
        <button
          onClick={() => setShowCreate(true)}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-purple-700 hover:bg-purple-800 text-white text-sm font-semibold shadow-sm shadow-purple-200 transition"
        >
          <Plus className="h-4 w-4" />
          Create Manual Order
        </button>
      </div>

      {/* Filters */}
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search order #, customer name, or phone..."
            className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-white border border-slate-200 text-sm outline-none focus:border-purple-600"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="px-3.5 py-2.5 rounded-xl bg-white border border-slate-200 text-sm"
        >
          <option value="">All Statuses</option>
          {ORDER_STATUSES.map((s) => (
            <option key={s} value={s}>{s}</option>
          ))}
        </select>
        <select
          value={channelFilter}
          onChange={(e) => setChannelFilter(e.target.value)}
          className="px-3.5 py-2.5 rounded-xl bg-white border border-slate-200 text-sm"
        >
          <option value="">All Channels</option>
          {CHANNELS.map((c) => (
            <option key={c} value={c}>{c}</option>
          ))}
        </select>
      </div>

      {/* Modern Orders Table */}
      <div className="bg-white rounded-2xl border border-slate-200/80 overflow-hidden shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50/80 text-xs text-slate-500 uppercase">
              <tr>
                <th className="px-5 py-3.5 font-medium">Order #</th>
                <th className="px-5 py-3.5 font-medium">Customer</th>
                <th className="px-5 py-3.5 font-medium">Channel</th>
                <th className="px-5 py-3.5 font-medium">Order Status</th>
                <th className="px-5 py-3.5 font-medium">Payment</th>
                <th className="px-5 py-3.5 font-medium text-right">Total / Due</th>
                <th className="px-5 py-3.5 font-medium text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {orders.map((order) => (
                <tr key={order.id} className="hover:bg-purple-50/30 transition">
                  <td className="px-5 py-3.5 font-semibold text-slate-900">
                    {order.order_number}
                    <span className="block text-[11px] font-normal text-slate-400">
                      {new Date(order.created_at).toLocaleDateString()}
                    </span>
                  </td>
                  <td className="px-5 py-3.5">
                    <p className="font-medium text-slate-800">{order.customer_name}</p>
                    <p className="text-xs text-slate-500">{order.customer_phone}</p>
                  </td>
                  <td className="px-5 py-3.5"><StatusBadge value={order.channel} /></td>
                  <td className="px-5 py-3.5"><StatusBadge value={order.status} /></td>
                  <td className="px-5 py-3.5"><StatusBadge value={order.payment_status} /></td>
                  <td className="px-5 py-3.5 text-right">
                    <p className="font-semibold text-slate-900">{formatCurrency(order.total_amount)}</p>
                    {Number(order.balance_due) > 0 && (
                      <p className="text-xs text-rose-600">Due: {formatCurrency(order.balance_due)}</p>
                    )}
                  </td>
                  <td className="px-5 py-3.5 text-right">
                    <button
                      onClick={() => {
                        setSelectedOrder(order);
                        setPaymentAmount(String(order.balance_due));
                        setWaFeedback(null);
                      }}
                      className="px-3 py-1.5 rounded-lg bg-purple-50 text-purple-700 hover:bg-purple-100 text-xs font-semibold transition"
                    >
                      Manage
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Order Detail Drawer / Modal */}
      {selectedOrder && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex justify-end">
          <div className="bg-white w-full max-w-xl h-full overflow-y-auto p-6 shadow-2xl space-y-6">
            <div className="flex items-start justify-between border-b border-slate-100 pb-4">
              <div>
                <h2 className="text-lg font-bold text-slate-900">{selectedOrder.order_number}</h2>
                <p className="text-xs text-slate-500">
                  {selectedOrder.customer_name} • {selectedOrder.customer_phone}
                </p>
              </div>
              <button
                onClick={() => setSelectedOrder(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-800"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Quick Actions: Receipt PDF & WhatsApp Confirmation */}
            <div className="flex flex-wrap gap-2">
              <button
                onClick={() =>
                  downloadBlob(`/orders/${selectedOrder.id}/receipt/`, `receipt-${selectedOrder.order_number}.pdf`)
                }
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold"
              >
                <FileText className="h-3.5 w-3.5" />
                Download PDF Receipt
              </button>
              <button
                onClick={() => handleWhatsAppConfirm(selectedOrder)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold"
              >
                <MessageCircle className="h-3.5 w-3.5" />
                WhatsApp Confirmation
              </button>
              {Number(selectedOrder.balance_due) > 0 && selectedOrder.whatsapp_payment_reminder_link && (
                <a
                  href={selectedOrder.whatsapp_payment_reminder_link}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-xs font-semibold"
                >
                  <BellRing className="h-3.5 w-3.5" />
                  Payment Reminder
                </a>
              )}
              {selectedOrder.tracking_url && (
                <button
                  onClick={() => {
                    navigator.clipboard.writeText(selectedOrder.tracking_url);
                    setCopiedTrack(true);
                    setTimeout(() => setCopiedTrack(false), 1800);
                  }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-purple-50 hover:bg-purple-100 text-purple-800 text-xs font-semibold border border-purple-200/70"
                >
                  {copiedTrack ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                  {copiedTrack ? "Tracking Link Copied" : "Copy Track Link"}
                </button>
              )}
            </div>

            {waFeedback && (
              <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 space-y-2 text-xs">
                <p className="font-semibold text-emerald-900">{waFeedback.detail || "Message dispatched!"}</p>
                {waFeedback.whatsapp_link && (
                  <a
                    href={waFeedback.whatsapp_link}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-700 text-white font-semibold"
                  >
                    Open in WhatsApp →
                  </a>
                )}
              </div>
            )}

            {/* Status Update */}
            <div className="space-y-2">
              <label className="text-xs font-semibold text-slate-600 uppercase">Order Status</label>
              <div className="flex flex-wrap gap-1.5">
                {ORDER_STATUSES.map((st) => (
                  <button
                    key={st}
                    onClick={() => handleStatusChange(selectedOrder.id, st)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition ${
                      selectedOrder.status === st
                        ? "bg-purple-700 text-white border-purple-700"
                        : "bg-white text-slate-600 border-slate-200 hover:border-purple-400"
                    }`}
                  >
                    {st}
                  </button>
                ))}
              </div>
            </div>

            {/* Items */}
            <div className="rounded-xl border border-slate-200 overflow-hidden">
              <div className="px-4 py-2.5 bg-slate-50 text-xs font-semibold text-slate-600">
                Order Items
              </div>
              <div className="divide-y divide-slate-100">
                {selectedOrder.items?.map((item) => (
                  <div key={item.id} className="px-4 py-2.5 flex justify-between text-sm">
                    <span>
                      {item.quantity}x {item.product_name}
                      {item.variation_name && (
                        <span className="text-xs text-slate-500"> ({item.variation_name})</span>
                      )}
                    </span>
                    <span className="font-semibold">{formatCurrency(item.line_total)}</span>
                  </div>
                ))}
              </div>
              <div className="px-4 py-3 bg-purple-50/50 border-t border-slate-100 space-y-1 text-sm">
                <div className="flex justify-between text-slate-600">
                  <span>Delivery ({selectedOrder.delivery_method})</span>
                  <span>{formatCurrency(selectedOrder.delivery_fee)}</span>
                </div>
                <div className="flex justify-between font-bold text-slate-900">
                  <span>Total</span>
                  <span>{formatCurrency(selectedOrder.total_amount)}</span>
                </div>
                <div className="flex justify-between text-emerald-700 font-medium">
                  <span>Paid</span>
                  <span>{formatCurrency(selectedOrder.amount_paid)}</span>
                </div>
                <div className="flex justify-between text-rose-700 font-semibold">
                  <span>Balance Due</span>
                  <span>{formatCurrency(selectedOrder.balance_due)}</span>
                </div>
              </div>
            </div>

            {/* Record Payment */}
            {Number(selectedOrder.balance_due) > 0 && (
              <form onSubmit={handleRecordPayment} className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
                <div className="flex items-center gap-2 text-xs font-semibold text-slate-700 uppercase">
                  <CreditCard className="h-4 w-4 text-purple-700" />
                  Record Payment
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="number"
                    step="0.01"
                    required
                    value={paymentAmount}
                    onChange={(e) => setPaymentAmount(e.target.value)}
                    placeholder="Amount"
                    className="px-3 py-2 rounded-lg bg-white border border-slate-200 text-sm"
                  />
                  <select
                    value={paymentMethod}
                    onChange={(e) => setPaymentMethod(e.target.value)}
                    className="px-3 py-2 rounded-lg bg-white border border-slate-200 text-sm"
                  >
                    <option value="BANK_TRANSFER">Bank Transfer</option>
                    <option value="CASH">Cash / COD</option>
                    <option value="STRIPE">Stripe</option>
                    <option value="PAYSTACK">Paystack</option>
                    <option value="MOBILE_MONEY">Mobile Money</option>
                  </select>
                </div>
                <button
                  type="submit"
                  className="w-full py-2 rounded-lg bg-purple-700 hover:bg-purple-800 text-white text-xs font-semibold"
                >
                  Save Payment & Sync Balance
                </button>
              </form>
            )}

            {/* Delivery info */}
            <div className="p-4 rounded-xl border border-slate-200 text-sm space-y-1">
              <div className="flex items-center gap-2 text-xs font-semibold text-slate-600 uppercase mb-1">
                <Truck className="h-4 w-4 text-purple-700" />
                Delivery Information
              </div>
              <p className="text-slate-700">{selectedOrder.delivery_address || "No delivery address set."}</p>
              {selectedOrder.tracking_number && (
                <p className="text-xs text-purple-700 font-medium">
                  Tracking: {selectedOrder.tracking_number}
                </p>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Create Manual Order Modal */}
      {showCreate && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-xl w-full p-6 shadow-xl space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-slate-900">Create Manual Order</h2>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowDmParser((v) => !v)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-purple-50 hover:bg-purple-100 text-purple-800 text-xs font-semibold"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  Paste DM
                </button>
                <button onClick={() => setShowCreate(false)}>
                  <X className="h-5 w-5 text-slate-400" />
                </button>
              </div>
            </div>

            {showDmParser && (
              <div className="p-3.5 rounded-xl bg-purple-50/70 border border-purple-200 space-y-2">
                <p className="text-xs font-semibold text-purple-900">
                  Paste a WhatsApp or Instagram DM to auto-fill customer, phone, address & items:
                </p>
                <textarea
                  rows={3}
                  value={dmText}
                  onChange={(e) => setDmText(e.target.value)}
                  placeholder="Name: Sarah Mills&#10;Phone: +15558889900&#10;Address: 42 Mercer St, NY&#10;2x Velvet Serum"
                  className="w-full px-3 py-2 rounded-lg bg-white border border-purple-200 text-xs"
                />
                <button
                  type="button"
                  onClick={parseDmMessage}
                  className="px-3.5 py-1.5 rounded-lg bg-purple-700 hover:bg-purple-800 text-white text-xs font-semibold"
                >
                  Auto-Fill Order Form
                </button>
              </div>
            )}
            <form onSubmit={handleCreateOrder} className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <input
                  required
                  placeholder="Customer Full Name"
                  value={newOrder.customer_name}
                  onChange={(e) => setNewOrder({ ...newOrder, customer_name: e.target.value })}
                  className="px-3.5 py-2 rounded-xl border border-slate-200 text-sm"
                />
                <input
                  required
                  placeholder="Phone / WhatsApp"
                  value={newOrder.customer_phone}
                  onChange={(e) => setNewOrder({ ...newOrder, customer_phone: e.target.value })}
                  className="px-3.5 py-2 rounded-xl border border-slate-200 text-sm"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <select
                  value={newOrder.channel}
                  onChange={(e) => setNewOrder({ ...newOrder, channel: e.target.value })}
                  className="px-3.5 py-2 rounded-xl border border-slate-200 text-sm bg-white"
                >
                  {CHANNELS.map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
                <input
                  type="number"
                  step="0.01"
                  placeholder="Delivery Fee"
                  value={newOrder.delivery_fee}
                  onChange={(e) => setNewOrder({ ...newOrder, delivery_fee: e.target.value })}
                  className="px-3.5 py-2 rounded-xl border border-slate-200 text-sm"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <input
                  placeholder="Delivery Address"
                  value={newOrder.delivery_address}
                  onChange={(e) => setNewOrder({ ...newOrder, delivery_address: e.target.value })}
                  className="px-3.5 py-2 rounded-xl border border-slate-200 text-sm"
                />
                <input
                  placeholder="Promo Code (e.g. IG10)"
                  value={newOrder.promo_code}
                  onChange={(e) =>
                    setNewOrder({ ...newOrder, promo_code: e.target.value.toUpperCase() })
                  }
                  className="px-3.5 py-2 rounded-xl border border-slate-200 text-sm font-mono uppercase"
                />
              </div>

              <div className="space-y-2">
                <div className="flex justify-between items-center">
                  <span className="text-xs font-semibold text-slate-600 uppercase">Order Items</span>
                  <button
                    type="button"
                    onClick={() =>
                      setNewOrder({
                        ...newOrder,
                        items: [...newOrder.items, { product: "", quantity: 1 }],
                      })
                    }
                    className="text-xs font-semibold text-purple-700"
                  >
                    + Add Item
                  </button>
                </div>
                {newOrder.items.map((item, idx) => (
                  <div key={idx} className="flex gap-2">
                    <select
                      required
                      value={item.product}
                      onChange={(e) => {
                        const next = [...newOrder.items];
                        next[idx].product = e.target.value;
                        setNewOrder({ ...newOrder, items: next });
                      }}
                      className="flex-1 px-3 py-2 rounded-xl border border-slate-200 text-sm bg-white"
                    >
                      <option value="">Select product...</option>
                      {products.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name} ({formatCurrency(p.effective_price)})
                        </option>
                      ))}
                    </select>
                    <input
                      type="number"
                      min={1}
                      value={item.quantity}
                      onChange={(e) => {
                        const next = [...newOrder.items];
                        next[idx].quantity = e.target.value;
                        setNewOrder({ ...newOrder, items: next });
                      }}
                      className="w-20 px-3 py-2 rounded-xl border border-slate-200 text-sm"
                    />
                  </div>
                ))}
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowCreate(false)}
                  className="px-4 py-2 rounded-xl border border-slate-200 text-sm"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-purple-700 hover:bg-purple-800 text-white text-sm font-semibold"
                >
                  Create Order
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
