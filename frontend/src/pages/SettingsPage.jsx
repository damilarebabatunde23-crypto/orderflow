import React, { useEffect, useState } from "react";
import { Building2, Check, CreditCard, ImagePlus, Trash2, UserPlus, Users } from "lucide-react";
import { api, formatCurrency } from "../lib/api";
import { StatusBadge } from "../components/StatusBadge";

const CURRENCIES = ["USD", "NGN", "KES", "GBP", "EUR", "GHS", "ZAR", "CAD", "AUD"];

export function SettingsPage() {
  const [business, setBusiness] = useState(null);
  const [staff, setStaff] = useState([]);
  const [plans, setPlans] = useState([]);
  const [subscription, setSubscription] = useState(null);
  const [notice, setNotice] = useState("");
  const [logoFile, setLogoFile] = useState(null);
  const [logoPreview, setLogoPreview] = useState("");
  const [inviteForm, setInviteForm] = useState({
    email: "",
    first_name: "",
    last_name: "",
    password: "StaffPass123!",
  });

  const loadAll = async () => {
    const [bRes, sRes, pRes, subRes] = await Promise.all([
      api.get("/businesses/current/"),
      api.get("/businesses/staff/"),
      api.get("/subscription-plans/"),
      api.get("/subscriptions/current/").catch(() => ({ data: null })),
    ]);
    setBusiness(bRes.data);
    setStaff(sRes.data);
    setPlans(pRes.data.results || pRes.data);
    setSubscription(subRes.data);
  };

  useEffect(() => {
    loadAll();
  }, []);

  const flash = (msg) => {
    setNotice(msg);
    setTimeout(() => setNotice(""), 2800);
  };

  const saveBusiness = async (e) => {
    e.preventDefault();
    const fd = new FormData();
    fd.append("name", business.name || "");
    fd.append("description", business.description || "");
    fd.append("email", business.email || "");
    fd.append("phone", business.phone || "");
    fd.append("whatsapp_number", business.whatsapp_number || "");
    fd.append("instagram_handle", business.instagram_handle || "");
    fd.append("address", business.address || "");
    fd.append("currency", business.currency || "USD");
    fd.append("tax_rate", String(Number(business.tax_rate || 0)));
    if (logoFile) {
      fd.append("logo", logoFile);
    }
    const { data } = await api.patch("/businesses/current/", fd, {
      headers: { "Content-Type": "multipart/form-data" },
    });
    setBusiness(data);
    setLogoFile(null);
    setLogoPreview("");
    flash("Store profile, logo, currency & tax settings updated.");
  };

  const handleInviteStaff = async (e) => {
    e.preventDefault();
    await api.post("/businesses/invite-staff/", inviteForm);
    setInviteForm({ email: "", first_name: "", last_name: "", password: "StaffPass123!" });
    await loadAll();
    flash("Staff member invited to your workspace.");
  };

  const handleRemoveStaff = async (membershipId) => {
    if (!window.confirm("Remove this staff member?")) return;
    await api.delete(`/businesses/staff/${membershipId}/`);
    loadAll();
  };

  const handleSwitchPlan = async (planId) => {
    const { data } = await api.patch("/subscriptions/current/", { plan: planId });
    if (data.requires_payment && data.checkout_url) {
      window.location.href = data.checkout_url;
      return;
    }
    setSubscription(data);
    flash(`Switched subscription to ${data.plan_detail?.name} plan.`);
  };

  if (!business) {
    return <div className="p-6 text-sm text-slate-500">Loading settings...</div>;
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Settings, Team & Billing</h1>
        <p className="text-sm text-slate-500">
          Configure your store profile, multi-currency & tax rate, staff seats, and subscription plan.
        </p>
      </div>

      {notice && (
        <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-sm font-medium text-emerald-800">
          {notice}
        </div>
      )}

      {/* Business Profile, Currency & Tax */}
      <form
        onSubmit={saveBusiness}
        className="bg-white rounded-2xl border border-slate-200/80 p-6 space-y-4"
      >
        <div className="flex items-center gap-2.5 pb-3 border-b border-slate-100">
          <div className="p-2 rounded-xl bg-purple-50 text-purple-700">
            <Building2 className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-base font-bold text-slate-900">Store Profile, Currency & Tax</h2>
            <p className="text-xs text-slate-500">
              Updates invoices, PDF receipts, storefront pricing, and tax calculations.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Business Name</label>
            <input
              required
              value={business.name}
              onChange={(e) => setBusiness({ ...business, name: e.target.value })}
              className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Store Currency</label>
            <select
              value={business.currency}
              onChange={(e) => setBusiness({ ...business, currency: e.target.value })}
              className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm bg-white"
            >
              {CURRENCIES.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Tax / VAT Rate (%)
            </label>
            <input
              type="number"
              step="0.01"
              min="0"
              max="50"
              value={business.tax_rate || 0}
              onChange={(e) => setBusiness({ ...business, tax_rate: e.target.value })}
              className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">WhatsApp Number</label>
            <input
              value={business.whatsapp_number || ""}
              onChange={(e) => setBusiness({ ...business, whatsapp_number: e.target.value })}
              className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Instagram Handle</label>
            <input
              value={business.instagram_handle || ""}
              onChange={(e) => setBusiness({ ...business, instagram_handle: e.target.value })}
              className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Store Logo</label>
            <div className="flex items-center gap-3">
              {(logoPreview || business.resolved_logo_url) && (
                <img
                  src={logoPreview || business.resolved_logo_url}
                  alt="Store logo"
                  className="h-10 w-10 rounded-xl object-cover border border-slate-200 shrink-0"
                />
              )}
              <label className="flex-1 inline-flex items-center justify-center gap-2 px-3 py-2 rounded-xl border border-dashed border-purple-300 bg-purple-50/40 hover:bg-purple-50 text-xs font-semibold text-purple-800 cursor-pointer transition">
                <ImagePlus className="h-4 w-4" />
                <span className="truncate">{logoFile ? logoFile.name : "Upload Logo"}</span>
                <input
                  type="file"
                  accept="image/*"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) {
                      setLogoFile(file);
                      setLogoPreview(URL.createObjectURL(file));
                    }
                  }}
                  className="hidden"
                />
              </label>
            </div>
          </div>
        </div>

        <button
          type="submit"
          className="px-5 py-2 rounded-xl bg-purple-700 hover:bg-purple-800 text-white text-sm font-semibold"
        >
          Save Store Settings
        </button>
      </form>

      {/* Team Management */}
      <div className="bg-white rounded-2xl border border-slate-200/80 p-6 space-y-5">
        <div className="flex items-center gap-2.5 pb-3 border-b border-slate-100">
          <div className="p-2 rounded-xl bg-indigo-50 text-indigo-700">
            <Users className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-base font-bold text-slate-900">Team & Staff Members</h2>
            <p className="text-xs text-slate-500">
              Invite staff to help manage orders, inventory, and deliveries.
            </p>
          </div>
        </div>

        <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden">
          {staff.map((m) => (
            <div key={m.id} className="px-4 py-3 flex items-center justify-between text-sm">
              <div>
                <p className="font-semibold text-slate-900">{m.user_name}</p>
                <p className="text-xs text-slate-500">{m.user_email}</p>
              </div>
              <div className="flex items-center gap-3">
                <StatusBadge value={m.role} />
                {m.role !== "OWNER" && (
                  <button
                    onClick={() => handleRemoveStaff(m.id)}
                    className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>

        <form onSubmit={handleInviteStaff} className="grid grid-cols-1 md:grid-cols-4 gap-3 pt-1">
          <input
            type="email"
            required
            placeholder="Staff Email *"
            value={inviteForm.email}
            onChange={(e) => setInviteForm({ ...inviteForm, email: e.target.value })}
            className="px-3.5 py-2 rounded-xl border border-slate-200 text-sm"
          />
          <input
            placeholder="First Name"
            value={inviteForm.first_name}
            onChange={(e) => setInviteForm({ ...inviteForm, first_name: e.target.value })}
            className="px-3.5 py-2 rounded-xl border border-slate-200 text-sm"
          />
          <input
            placeholder="Last Name"
            value={inviteForm.last_name}
            onChange={(e) => setInviteForm({ ...inviteForm, last_name: e.target.value })}
            className="px-3.5 py-2 rounded-xl border border-slate-200 text-sm"
          />
          <button
            type="submit"
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-sm font-semibold"
          >
            <UserPlus className="h-4 w-4" />
            Invite Staff
          </button>
        </form>
      </div>

      {/* Subscription Plan */}
      <div className="bg-white rounded-2xl border border-slate-200/80 p-6 space-y-4">
        <div className="flex items-center gap-2.5 pb-3 border-b border-slate-100">
          <div className="p-2 rounded-xl bg-emerald-50 text-emerald-700">
            <CreditCard className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-base font-bold text-slate-900">Subscription Plan</h2>
            <p className="text-xs text-slate-500">
              Current Plan:{" "}
              <strong className="text-purple-800">
                {subscription?.plan_detail?.name || "Starter"}
              </strong>
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {plans.map((plan) => {
            const isCurrent = subscription?.plan === plan.id;
            return (
              <div
                key={plan.id}
                className={`p-5 rounded-2xl border flex flex-col justify-between space-y-4 ${
                  isCurrent
                    ? "border-purple-600 bg-purple-50/40 ring-1 ring-purple-600"
                    : "border-slate-200"
                }`}
              >
                <div>
                  <div className="flex items-center justify-between">
                    <h3 className="font-bold text-slate-900">{plan.name}</h3>
                    {isCurrent && (
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-purple-700">
                        <Check className="h-3.5 w-3.5" /> Active
                      </span>
                    )}
                  </div>
                  <p className="text-2xl font-extrabold text-slate-900 mt-2">
                    {formatCurrency(plan.price_monthly)}
                    <span className="text-xs font-normal text-slate-500">/mo</span>
                  </p>
                  <p className="text-xs text-slate-500 mt-1">{plan.description}</p>
                  <ul className="mt-3 space-y-1 text-xs text-slate-600">
                    <li>Up to {plan.max_products} products</li>
                    <li>Up to {plan.max_orders_per_month} orders/mo</li>
                    <li>Up to {plan.max_staff} team seats</li>
                  </ul>
                </div>

                <button
                  disabled={isCurrent}
                  onClick={() => handleSwitchPlan(plan.id)}
                  className={`w-full py-2 rounded-xl text-xs font-semibold transition ${
                    isCurrent
                      ? "bg-purple-100 text-purple-700 cursor-default"
                      : "bg-purple-700 hover:bg-purple-800 text-white"
                  }`}
                >
                  {isCurrent ? "Current Plan" : `Switch to ${plan.name}`}
                </button>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
