import React, { useEffect, useState } from "react";
import { Check, Copy, ExternalLink, ImagePlus, Info, MessageSquare, ShieldCheck, Store } from "lucide-react";
import { api } from "../lib/api";
import { StatusBadge } from "../components/StatusBadge";

export function SocialStorefrontPage() {
  const [config, setConfig] = useState(null);
  const [waConfig, setWaConfig] = useState({
    channel: "WHATSAPP_BUSINESS_API",
    is_enabled: false,
    is_authorized: false,
    phone_number_id: "",
    waba_id: "",
    webhook_verify_token: "",
    access_token: "",
  });
  const [savedNotice, setSavedNotice] = useState("");
  const [copied, setCopied] = useState(false);
  const [bannerFile, setBannerFile] = useState(null);
  const [bannerPreview, setBannerPreview] = useState("");

  useEffect(() => {
    api.get("/storefront/config/").then((res) => setConfig(res.data));
    api.get("/integrations/").then((res) => {
      const list = res.data.results || res.data;
      const wa = list.find((i) => i.channel === "WHATSAPP_BUSINESS_API");
      if (wa) {
        setWaConfig((prev) => ({
          ...prev,
          is_enabled: wa.is_enabled,
          is_authorized: wa.is_authorized,
          phone_number_id: wa.phone_number_id || "",
          waba_id: wa.waba_id || "",
          webhook_verify_token: wa.webhook_verify_token || "",
          status: wa.status,
          has_access_token: wa.has_access_token,
        }));
      }
    });
  }, []);

  const saveStorefront = async (e) => {
    e.preventDefault();
    const fd = new FormData();
    fd.append("tagline", config.tagline || "");
    fd.append("welcome_message", config.welcome_message || "");
    fd.append("accent_color", config.accent_color || "#5B21B6");
    fd.append("delivery_fee_flat", String(config.delivery_fee_flat ?? "0"));
    fd.append("free_delivery_threshold", String(config.free_delivery_threshold ?? "0"));
    fd.append("is_published", String(Boolean(config.is_published)));
    fd.append("enable_whatsapp_checkout", String(Boolean(config.enable_whatsapp_checkout)));
    fd.append("enable_online_checkout", String(Boolean(config.enable_online_checkout)));
    if (bannerFile) {
      fd.append("banner_image", bannerFile);
    }
    const { data } = await api.patch("/storefront/config/", fd, {
      headers: { "Content-Type": "multipart/form-data" },
    });
    setConfig(data);
    setBannerFile(null);
    setBannerPreview("");
    setSavedNotice("Storefront settings & branding saved.");
    setTimeout(() => setSavedNotice(""), 2500);
  };

  const saveWhatsApp = async (e) => {
    e.preventDefault();
    const { data } = await api.post("/integrations/", waConfig);
    setWaConfig((prev) => ({ ...prev, status: data.status, access_token: "" }));
    setSavedNotice("WhatsApp Business Platform configuration updated.");
    setTimeout(() => setSavedNotice(""), 2500);
  };

  const copyStoreUrl = () => {
    if (!config?.public_url) return;
    navigator.clipboard.writeText(config.public_url);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Social Commerce & Storefront</h1>
        <p className="text-sm text-slate-500">
          Share your public catalogue link and configure authorized WhatsApp Business Platform APIs.
        </p>
      </div>

      {savedNotice && (
        <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-sm font-medium text-emerald-800">
          {savedNotice}
        </div>
      )}

      {/* Public Storefront Settings */}
      {config && (
        <div className="bg-white rounded-2xl border border-slate-200/80 p-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-4 border-b border-slate-100">
            <div className="flex items-center gap-2.5">
              <div className="p-2 rounded-xl bg-purple-50 text-purple-700">
                <Store className="h-5 w-5" />
              </div>
              <div>
                <h2 className="text-base font-bold text-slate-900">Public Online Storefront</h2>
                <p className="text-xs text-slate-500">Share this link in your Instagram bio and WhatsApp status.</p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={copyStoreUrl}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-purple-50 hover:bg-purple-100 text-purple-800 text-xs font-semibold"
              >
                {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                {copied ? "Copied Link" : "Copy Store Link"}
              </button>
              <a
                href={`/store/${config.business_slug}`}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-purple-700 hover:bg-purple-800 text-white text-xs font-semibold"
              >
                Open Store <ExternalLink className="h-3.5 w-3.5" />
              </a>
            </div>
          </div>

          <form onSubmit={saveStorefront} className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Storefront Tagline</label>
                <input
                  value={config.tagline || ""}
                  onChange={(e) => setConfig({ ...config, tagline: e.target.value })}
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Flat Delivery Fee</label>
                  <input
                    type="number"
                    step="0.01"
                    value={config.delivery_fee_flat}
                    onChange={(e) => setConfig({ ...config, delivery_fee_flat: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Free Delivery Over</label>
                  <input
                    type="number"
                    step="0.01"
                    value={config.free_delivery_threshold}
                    onChange={(e) => setConfig({ ...config, free_delivery_threshold: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
                  />
                </div>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Welcome Banner Message</label>
              <textarea
                rows={2}
                value={config.welcome_message || ""}
                onChange={(e) => setConfig({ ...config, welcome_message: e.target.value })}
                className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm"
              />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Hero Banner Photo (Optional)
                </label>
                <div className="flex items-center gap-3">
                  {(bannerPreview || config.banner_image_url) && (
                    <img
                      src={bannerPreview || config.banner_image_url}
                      alt="Banner preview"
                      className="h-12 w-20 rounded-xl object-cover border border-slate-200 shrink-0"
                    />
                  )}
                  <label className="flex-1 inline-flex items-center justify-center gap-2 px-3.5 py-2.5 rounded-xl border border-dashed border-purple-300 bg-purple-50/40 hover:bg-purple-50 text-xs font-semibold text-purple-800 cursor-pointer transition">
                    <ImagePlus className="h-4 w-4" />
                    <span>{bannerFile ? bannerFile.name : "Upload Banner Image"}</span>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (file) {
                          setBannerFile(file);
                          setBannerPreview(URL.createObjectURL(file));
                        }
                      }}
                      className="hidden"
                    />
                  </label>
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Brand Theme Color
                </label>
                <div className="flex items-center gap-2">
                  {["#5B21B6", "#047857", "#BE123C", "#1E293B", "#4338CA"].map((hex) => (
                    <button
                      key={hex}
                      type="button"
                      onClick={() => setConfig({ ...config, accent_color: hex })}
                      style={{ backgroundColor: hex }}
                      className={`h-8 w-8 rounded-full border-2 transition ${
                        config.accent_color === hex ? "border-slate-900 scale-110" : "border-white shadow-xs"
                      }`}
                    />
                  ))}
                  <input
                    type="color"
                    value={config.accent_color || "#5B21B6"}
                    onChange={(e) => setConfig({ ...config, accent_color: e.target.value })}
                    className="h-8 w-10 rounded cursor-pointer border border-slate-200"
                  />
                </div>
              </div>
            </div>

            <div className="flex flex-wrap gap-6 text-sm text-slate-700">
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={config.is_published}
                  onChange={(e) => setConfig({ ...config, is_published: e.target.checked })}
                  className="rounded text-purple-700"
                />
                Storefront Published
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={config.enable_online_checkout}
                  onChange={(e) => setConfig({ ...config, enable_online_checkout: e.target.checked })}
                  className="rounded text-purple-700"
                />
                Enable Online Cart Checkout
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={config.enable_whatsapp_checkout}
                  onChange={(e) => setConfig({ ...config, enable_whatsapp_checkout: e.target.checked })}
                  className="rounded text-purple-700"
                />
                Enable WhatsApp Order Sharing
              </label>
            </div>

            <button
              type="submit"
              className="px-5 py-2 rounded-xl bg-purple-700 hover:bg-purple-800 text-white text-sm font-semibold"
            >
              Save Storefront Settings
            </button>
          </form>
        </div>
      )}

      {/* WhatsApp Business Platform API Integration */}
      <div className="bg-white rounded-2xl border border-slate-200/80 p-6 space-y-5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-emerald-50 text-emerald-700">
              <MessageSquare className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900">
                WhatsApp Business Platform (Meta Cloud API)
              </h2>
              <p className="text-xs text-slate-500">
                Connect official Meta credentials when approved for automated order confirmations.
              </p>
            </div>
          </div>
          <StatusBadge value={waConfig.status || "DISCONNECTED"} />
        </div>

        <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 flex gap-3 text-xs text-slate-600">
          <Info className="h-4 w-4 text-purple-700 shrink-0 mt-0.5" />
          <p>
            <strong>Compliance Notice:</strong> OrderFlow never scrapes or accesses personal
            WhatsApp or Instagram DMs. Automated message delivery requires an authorized Meta
            WhatsApp Business Cloud API account. Without API authorization, OrderFlow generates
            compliant one-click <code>wa.me</code> confirmation and product share links.
          </p>
        </div>

        <form onSubmit={saveWhatsApp} className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Phone Number ID</label>
              <input
                value={waConfig.phone_number_id}
                onChange={(e) => setWaConfig({ ...waConfig, phone_number_id: e.target.value })}
                placeholder="Meta Phone Number ID"
                className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">WABA ID</label>
              <input
                value={waConfig.waba_id}
                onChange={(e) => setWaConfig({ ...waConfig, waba_id: e.target.value })}
                placeholder="WhatsApp Business Account ID"
                className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Webhook Verify Token</label>
              <input
                value={waConfig.webhook_verify_token}
                onChange={(e) => setWaConfig({ ...waConfig, webhook_verify_token: e.target.value })}
                placeholder="Custom secret token"
                className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Permanent Access Token {waConfig.has_access_token && "(Saved)"}
              </label>
              <input
                type="password"
                value={waConfig.access_token}
                onChange={(e) => setWaConfig({ ...waConfig, access_token: e.target.value })}
                placeholder="EAAG..."
                className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm"
              />
            </div>
          </div>

          <div className="flex flex-wrap gap-6 text-sm text-slate-700">
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={waConfig.is_enabled}
                onChange={(e) => setWaConfig({ ...waConfig, is_enabled: e.target.checked })}
              />
              Enable Integration
            </label>
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={waConfig.is_authorized}
                onChange={(e) => setWaConfig({ ...waConfig, is_authorized: e.target.checked })}
              />
              <ShieldCheck className="h-4 w-4 text-emerald-600" />
              Meta Business API Authorized
            </label>
          </div>

          <button
            type="submit"
            className="px-5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-sm font-semibold"
          >
            Save Integration Credentials
          </button>
        </form>
      </div>
    </div>
  );
}
