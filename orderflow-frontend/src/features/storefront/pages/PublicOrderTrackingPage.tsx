import { useEffect, useState } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import {
  CheckCircle2,
  Clock,
  CreditCard,
  FileText,
  Landmark,
  MessageCircle,
  Package,
  Search,
  ShieldCheck,
  Store,
  Truck,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { extractApiError } from "@/lib/apiClient";
import { formatMoney } from "@/lib/utils";
import { submitPublicBankTransferRequest } from "@/features/payments/api";
import { NIGERIAN_BANKS } from "@/features/payments/schemas";
import type { PublicTrackedOrder } from "@/types/api";
import {
  fetchTrackedOrderRequest,
  initPublicPaystackRequest,
  verifyPaystackReferenceRequest,
} from "../api";

const PROGRESS_STEPS = [
  { key: "PENDING", label: "Placed" },
  { key: "CONFIRMED", label: "Confirmed" },
  { key: "PROCESSING", label: "Processing" },
  { key: "SHIPPED", label: "Out / Shipped" },
  { key: "DELIVERED", label: "Delivered" },
] as const;

export function PublicOrderTrackingPage() {
  const { orderNumber } = useParams<{ orderNumber?: string }>();
  const [searchParams] = useSearchParams();

  const [query, setQuery] = useState(orderNumber || "");
  const [order, setOrder] = useState<PublicTrackedOrder | null>(null);
  const [loading, setLoading] = useState(Boolean(orderNumber));
  const [error, setError] = useState("");
  const [payBusy, setPayBusy] = useState(false);
  const [transferModalOpen, setTransferModalOpen] = useState(false);
  const [transferBusy, setTransferBusy] = useState(false);
  const [transferSubmittedRef, setTransferSubmittedRef] = useState("");
  const [transferForm, setTransferForm] = useState({
    sender_name: "",
    bank_name: "",
    transfer_reference: "",
    notes: "",
  });

  const loadOrder = async (num: string) => {
    if (!num.trim()) return;
    setLoading(true);
    setError("");
    try {
      const data = await fetchTrackedOrderRequest(num.trim());
      setOrder(data);
    } catch (err) {
      setOrder(null);
      setError(extractApiError(err, `Order "${num}" could not be found.`));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const ref = searchParams.get("reference") || searchParams.get("trxref");
    if (ref) {
      verifyPaystackReferenceRequest(ref)
        .then(() => {
          toast.success("Paystack payment verified! Your order is marked Paid.");
        })
        .catch(() => undefined)
        .finally(() => {
          if (orderNumber) void loadOrder(orderNumber);
        });
    } else if (orderNumber) {
      void loadOrder(orderNumber);
    }
  }, [orderNumber, searchParams]);

  const activeStepIndex = (() => {
    if (!order) return -1;
    if (order.status === "COMPLETED" || order.status === "DELIVERED") return 4;
    if (order.status === "OUT_FOR_DELIVERY" || order.status === "SHIPPED") return 3;
    if (order.status === "READY_FOR_DISPATCH" || order.status === "PROCESSING") return 2;
    if (order.status === "CONFIRMED") return 1;
    if (order.status === "PENDING" || order.status === "AWAITING_CONFIRMATION") return 0;
    return -1;
  })();

  const handlePayBalance = async () => {
    if (!order) return;
    setPayBusy(true);
    try {
      const res = await initPublicPaystackRequest(order.order_number);
      if (res.is_live && res.checkout_url) {
        window.location.href = res.checkout_url;
      } else {
        toast.info(res.message);
      }
    } catch (err) {
      toast.error(extractApiError(err, "Could not initialize Paystack payment."));
    } finally {
      setPayBusy(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col">
      <header className="bg-white border-b border-slate-200/80">
        <div className="max-w-3xl mx-auto px-4 h-16 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <img src="/orderflow-icon.png" alt="OrderFlow NG" className="h-9 w-9 rounded-xl" />
            <div>
              <p className="font-extrabold text-sm leading-tight">OrderFlow NG Tracking</p>
              <p className="text-[11px] text-slate-500">Live order status &amp; digital receipt</p>
            </div>
          </div>

          {order?.business_slug && (
            <Link
              to={`/store/${order.business_slug}`}
              className="inline-flex items-center gap-1.5 text-xs font-bold text-violet-700 hover:underline"
            >
              <Store className="h-3.5 w-3.5" />
              {order.business_name}
            </Link>
          )}
        </div>
      </header>

      <main className="flex-1 max-w-3xl w-full mx-auto px-4 py-8 space-y-5">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void loadOrder(query);
          }}
          className="bg-white rounded-2xl border border-slate-200 p-3.5 flex gap-2 shadow-xs"
        >
          <div className="relative flex-1">
            <Search className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Enter Order Number (e.g. OF-202612-A1B2C3)"
              className="pl-10 bg-white"
            />
          </div>
          <Button type="submit">Track Order</Button>
        </form>

        {loading && (
          <Card className="p-10 text-center text-xs text-slate-500 bg-white">
            Fetching live order details...
          </Card>
        )}

        {error && (
          <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-xs font-medium text-rose-700">
            {error}
          </div>
        )}

        {order && !loading && (
          <div className="space-y-4">
            <Card className="p-6 bg-white space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100">
                <div>
                  <p className="text-xs font-bold uppercase text-violet-700">
                    {order.business_name}
                  </p>
                  <h1 className="text-xl font-extrabold mt-0.5">Order {order.order_number}</h1>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Hi {order.customer_first_name} • Placed{" "}
                    {new Date(order.created_at).toLocaleDateString()}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <Badge variant="default">{order.status.replace(/_/g, " ")}</Badge>
                  <Badge
                    variant={
                      order.payment_status === "PAID"
                        ? "success"
                        : order.payment_status === "PARTIAL"
                        ? "warning"
                        : "danger"
                    }
                  >
                    {order.payment_status}
                  </Badge>
                </div>
              </div>

              {order.status === "CANCELLED" ? (
                <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700 font-semibold">
                  This order was cancelled. Contact {order.business_name} if you need assistance.
                </div>
              ) : (
                <div className="grid grid-cols-5 gap-2">
                  {PROGRESS_STEPS.map((st, idx) => {
                    const reached = idx <= activeStepIndex;
                    return (
                      <div key={st.key} className="flex flex-col items-center text-center">
                        <div
                          className={`h-8 w-8 rounded-full flex items-center justify-center text-xs font-bold ${
                            reached
                              ? "bg-violet-600 text-white shadow-xs"
                              : "bg-slate-100 text-slate-400"
                          }`}
                        >
                          {reached ? <CheckCircle2 className="h-4 w-4" /> : idx + 1}
                        </div>
                        <span
                          className={`mt-1.5 text-[11px] font-semibold ${
                            reached ? "text-slate-900" : "text-slate-400"
                          }`}
                        >
                          {st.label}
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}

              {(order.courier_name || order.tracking_number || order.estimated_delivery_date) && (
                <div className="p-3.5 rounded-xl bg-violet-50/60 border border-violet-100 flex flex-wrap gap-5 text-xs">
                  {order.courier_name && (
                    <span className="inline-flex items-center gap-1.5">
                      <Truck className="h-4 w-4 text-violet-600" />
                      <strong>Courier:</strong> {order.courier_name}
                    </span>
                  )}
                  {order.tracking_number && (
                    <span>
                      <strong>Tracking #:</strong>{" "}
                      <span className="font-mono font-bold">{order.tracking_number}</span>
                    </span>
                  )}
                  {order.estimated_delivery_date && (
                    <span className="inline-flex items-center gap-1">
                      <Clock className="h-3.5 w-3.5 text-violet-600" />
                      ETA: {order.estimated_delivery_date}
                    </span>
                  )}
                  {order.delivery_info?.proof_confirmed && (
                    <span className="inline-flex items-center gap-1 text-emerald-700 font-bold">
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Proof Confirmed
                      {order.delivery_info.received_by
                        ? ` (${order.delivery_info.received_by})`
                        : ""}
                    </span>
                  )}
                </div>
              )}

              <div className="flex flex-wrap gap-2">
                {Number(order.balance_due) > 0 && order.status !== "CANCELLED" && (
                  <>
                    <Button type="button" onClick={handlePayBalance} disabled={payBusy}>
                      <CreditCard className="h-4 w-4" />
                      {payBusy
                        ? "Connecting..."
                        : `Pay ${formatMoney(order.balance_due, order.currency)} via Paystack`}
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => setTransferModalOpen(true)}
                    >
                      <Landmark className="h-4 w-4 text-violet-600" />
                      Notify Bank Transfer
                    </Button>
                  </>
                )}

                <a
                  href={`/api/v1/track/${encodeURIComponent(order.order_number)}/receipt/`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold"
                >
                  <FileText className="h-3.5 w-3.5" />
                  Download PDF Receipt
                </a>

                {order.business_whatsapp && (
                  <a
                    href={`https://wa.me/${order.business_whatsapp.replace(/\D/g, "")}?text=${encodeURIComponent(
                      `Hi ${order.business_name}, checking in on my order ${order.order_number}.`
                    )}`}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold"
                  >
                    <MessageCircle className="h-3.5 w-3.5" />
                    WhatsApp Vendor
                  </a>
                )}
              </div>
              {transferSubmittedRef && (
                <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 flex items-start gap-2">
                  <ShieldCheck className="h-4 w-4 text-amber-600 shrink-0 mt-0.5" />
                  <div>
                    <strong>Transfer Reference {transferSubmittedRef} Submitted:</strong> Your
                    payment status will update automatically once {order.business_name} confirms
                    receipt on their bank statement.
                  </div>
                </div>
              )}
            </Card>

            {/* Order Items & Totals */}
            <Card className="overflow-hidden bg-white">
              <div className="px-5 py-3 bg-slate-50 border-b border-slate-100 flex items-center gap-2 text-xs font-extrabold text-slate-600 uppercase">
                <Package className="h-4 w-4 text-violet-600" />
                Order Summary ({order.delivery_method})
              </div>
              <div className="divide-y divide-slate-100">
                {order.items.map((item) => (
                  <div key={item.id} className="px-5 py-3 flex justify-between text-xs sm:text-sm">
                    <div>
                      <p className="font-bold">
                        {item.quantity}x {item.product_name}
                      </p>
                      {item.variation_name && (
                        <p className="text-xs text-slate-500">{item.variation_name}</p>
                      )}
                    </div>
                    <span className="font-bold">
                      {formatMoney(item.line_total, order.currency)}
                    </span>
                  </div>
                ))}
              </div>
              <div className="px-5 py-4 bg-slate-50/70 border-t border-slate-100 space-y-1 text-xs">
                <div className="flex justify-between text-slate-600">
                  <span>Subtotal</span>
                  <span>{formatMoney(order.subtotal, order.currency)}</span>
                </div>
                {Number(order.discount_total) > 0 && (
                  <div className="flex justify-between text-emerald-700 font-semibold">
                    <span>Discount {order.promo_code ? `(${order.promo_code})` : ""}</span>
                    <span>-{formatMoney(order.discount_total, order.currency)}</span>
                  </div>
                )}
                {Number(order.tax_amount) > 0 && (
                  <div className="flex justify-between text-slate-600">
                    <span>VAT / Tax</span>
                    <span>{formatMoney(order.tax_amount, order.currency)}</span>
                  </div>
                )}
                <div className="flex justify-between text-slate-600">
                  <span>Delivery</span>
                  <span>{formatMoney(order.delivery_fee, order.currency)}</span>
                </div>
                <div className="flex justify-between text-sm font-extrabold text-slate-900 pt-1.5 border-t border-slate-200">
                  <span>Total</span>
                  <span>{formatMoney(order.total_amount, order.currency)}</span>
                </div>
                <div className="flex justify-between text-[11px] text-slate-500 pt-0.5">
                  <span>Paid: {formatMoney(order.amount_paid, order.currency)}</span>
                  <span>Balance Due: {formatMoney(order.balance_due, order.currency)}</span>
                </div>
              </div>
              {transferSubmittedRef && (
                <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 flex items-start gap-2">
                  <ShieldCheck className="h-4 w-4 text-amber-600 shrink-0 mt-0.5" />
                  <div>
                    <strong>Transfer Reference {transferSubmittedRef} Submitted:</strong> Your
                    payment status will update automatically once {order.business_name} confirms
                    receipt on their bank statement.
                  </div>
                </div>
              )}
            </Card>
          </div>
        )}
      </main>

      {transferModalOpen && order && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-2xl max-w-md w-full shadow-2xl p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-extrabold">Submit Bank Transfer Details</h2>
              <button
                type="button"
                onClick={() => setTransferModalOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <p className="text-xs text-slate-500">
              Sent a bank transfer of{" "}
              <strong>{formatMoney(order.balance_due, order.currency)}</strong> for{" "}
              <strong>{order.order_number}</strong>? Submit your sender details so{" "}
              {order.business_name} can verify their bank alert.
            </p>

            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!transferForm.sender_name.trim() || !transferForm.bank_name.trim()) {
                  toast.error("Please enter your sender account name and bank.");
                  return;
                }
                setTransferBusy(true);
                try {
                  const res = await submitPublicBankTransferRequest(order.order_number, {
                    sender_name: transferForm.sender_name.trim(),
                    bank_name: transferForm.bank_name.trim(),
                    transfer_reference: transferForm.transfer_reference.trim(),
                    amount: Number(order.balance_due),
                    notes: transferForm.notes.trim(),
                  });
                  setTransferSubmittedRef(res.reference);
                  setTransferModalOpen(false);
                  toast.success(res.detail);
                } catch (err) {
                  toast.error(extractApiError(err, "Could not submit transfer details."));
                } finally {
                  setTransferBusy(false);
                }
              }}
              className="space-y-3"
            >
              <div>
                <Label>Sender Account Name *</Label>
                <Input
                  value={transferForm.sender_name}
                  onChange={(e) =>
                    setTransferForm((f) => ({ ...f, sender_name: e.target.value }))
                  }
                  placeholder="Account name shown on bank alert"
                  className="mt-1 bg-white"
                />
              </div>
              <div>
                <Label>Your Bank *</Label>
                <select
                  value={transferForm.bank_name}
                  onChange={(e) =>
                    setTransferForm((f) => ({ ...f, bank_name: e.target.value }))
                  }
                  className="mt-1 h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm"
                >
                  <option value="">Select bank...</option>
                  {NIGERIAN_BANKS.map((b) => (
                    <option key={b} value={b}>
                      {b}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <Label>NIP / Session Reference (Optional)</Label>
                <Input
                  value={transferForm.transfer_reference}
                  onChange={(e) =>
                    setTransferForm((f) => ({ ...f, transfer_reference: e.target.value }))
                  }
                  placeholder="Session ID or transaction reference"
                  className="mt-1 bg-white font-mono text-xs"
                />
              </div>
              <div className="pt-2 flex justify-end gap-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setTransferModalOpen(false)}
                >
                  Cancel
                </Button>
                <Button type="submit" disabled={transferBusy}>
                  {transferBusy ? "Submitting..." : "Submit for Verification"}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
