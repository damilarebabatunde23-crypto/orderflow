import React from "react";
import { Link } from "react-router-dom";
import {
  ArrowRight,
  BarChart3,
  Check,
  CreditCard,
  FileText,
  MessageCircle,
  Package,
  ShieldCheck,
  Sparkles,
  Store,
  Truck,
} from "lucide-react";

const FEATURES = [
  {
    icon: Store,
    title: "Instant Online Storefront",
    desc: "Share one clean link in your Instagram bio and WhatsApp status. Customers browse, pick variations, apply promo codes, and checkout in seconds.",
    color: "bg-purple-50 text-purple-700",
  },
  {
    icon: MessageCircle,
    title: "WhatsApp & DM Order Parser",
    desc: "Paste messy WhatsApp or Instagram DMs to auto-fill orders, send one-click order confirmations, and trigger polite payment reminders.",
    color: "bg-emerald-50 text-emerald-700",
  },
  {
    icon: CreditCard,
    title: "Paystack & Manual Payments",
    desc: "Accept instant online payments via Paystack or log bank transfers and cash-on-delivery with automatic balance & partial-payment tracking.",
    color: "bg-sky-50 text-sky-700",
  },
  {
    icon: Truck,
    title: "Live Order Tracking & Dispatch",
    desc: "Give every customer a live tracking link and downloadable PDF receipt while your team prints packing slips and marks orders shipped.",
    color: "bg-amber-50 text-amber-700",
  },
  {
    icon: BarChart3,
    title: "Real-Time Sales Analytics",
    desc: "See revenue trends, best-selling products, channel attribution (WhatsApp vs. Instagram vs. Storefront), and export CSV/PDF reports.",
    color: "bg-indigo-50 text-indigo-700",
  },
  {
    icon: ShieldCheck,
    title: "Team Seats & Multi-Currency",
    desc: "Invite staff members, configure NGN/USD/KES/GBP/EUR currency and VAT rates, and keep every business securely isolated.",
    color: "bg-fuchsia-50 text-fuchsia-700",
  },
];

const PLANS = [
  {
    name: "Starter",
    price: "$0",
    period: "/month",
    desc: "Everything a solo social media seller needs to get organized.",
    features: [
      "Up to 50 products & variations",
      "Up to 200 orders per month",
      "Public online storefront link",
      "PDF receipts & live order tracking",
      "2 team seats",
    ],
    cta: "Start Free",
    popular: false,
  },
  {
    name: "Growth",
    price: "$29",
    period: "/month",
    desc: "For growing Instagram & WhatsApp brands scaling daily orders.",
    features: [
      "Up to 500 products & promo codes",
      "Up to 2,500 orders per month",
      "Custom storefront colors & banner",
      "Paystack online checkout & CSV/PDF reports",
      "Up to 10 team seats",
    ],
    cta: "Start 14-Day Trial",
    popular: true,
  },
  {
    name: "Scale",
    price: "$79",
    period: "/month",
    desc: "High-volume social commerce teams & multi-channel brands.",
    features: [
      "10,000 products & unlimited promos",
      "50,000 orders per month",
      "Authorized WhatsApp Cloud API",
      "Courier dispatch & packing slips",
      "Up to 50 team seats + priority support",
    ],
    cta: "Go Scale",
    popular: false,
  },
];

export function LandingPage() {
  return (
    <div className="min-h-screen bg-white text-slate-900 flex flex-col">
      {/* Sticky Navigation */}
      <header className="sticky top-0 z-30 bg-white/90 backdrop-blur-md border-b border-slate-100">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
          <Link to="/" className="flex items-center gap-2.5">
            <img
              src="/orderflow-icon.png"
              alt="OrderFlow"
              className="h-9 w-9 rounded-xl object-contain shadow-xs"
            />
            <span className="font-extrabold text-lg tracking-tight text-slate-900">
              OrderFlow
            </span>
          </Link>

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-600">
            <a href="#features" className="hover:text-purple-700 transition">Features</a>
            <a href="#how-it-works" className="hover:text-purple-700 transition">How It Works</a>
            <a href="#pricing" className="hover:text-purple-700 transition">Pricing</a>
            <Link to="/track" className="hover:text-purple-700 transition">Track Order</Link>
            <Link to="/store/luxeaura-boutique" className="text-purple-700 font-semibold hover:underline">
              Live Demo Store
            </Link>
          </nav>

          <div className="flex items-center gap-2.5">
            <Link
              to="/login"
              className="px-4 py-2 rounded-xl text-sm font-semibold text-slate-700 hover:bg-slate-100 transition"
            >
              Sign In
            </Link>
            <Link
              to="/register"
              className="px-4 py-2 rounded-xl bg-purple-700 hover:bg-purple-800 text-white text-sm font-semibold shadow-sm shadow-purple-200 transition"
            >
              Start Free
            </Link>
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <section className="relative overflow-hidden pt-16 pb-20 lg:pt-24 lg:pb-28">
        <div className="absolute inset-0 -z-10 bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-purple-100/70 via-white to-white" />
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
          <div className="lg:col-span-6 space-y-6">
            <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-purple-50 border border-purple-200/70 text-purple-800 text-xs font-semibold">
              <Sparkles className="h-3.5 w-3.5" />
              Built for WhatsApp, Instagram & Online Sellers
            </div>
            <h1 className="text-4xl sm:text-5xl lg:text-6xl font-extrabold tracking-tight text-slate-900 leading-[1.1]">
              Turn social media chats into{" "}
              <span className="text-transparent bg-clip-text bg-gradient-to-r from-purple-700 to-violet-500">
                organized, paid orders.
              </span>
            </h1>
            <p className="text-base sm:text-lg text-slate-600 leading-relaxed max-w-xl">
              Stop losing track of orders in DMs. Give customers a mobile-friendly storefront,
              accept Paystack payments, generate instant PDF receipts, and track every delivery
              from one beautiful dashboard.
            </p>
            <div className="flex flex-wrap items-center gap-3 pt-2">
              <Link
                to="/register"
                className="inline-flex items-center gap-2 px-6 py-3.5 rounded-2xl bg-purple-700 hover:bg-purple-800 text-white font-semibold text-sm shadow-lg shadow-purple-200 transition"
              >
                Create Your Free Store
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                to="/store/luxeaura-boutique"
                className="inline-flex items-center gap-2 px-6 py-3.5 rounded-2xl bg-white hover:bg-slate-50 text-slate-800 font-semibold text-sm border border-slate-200 shadow-xs transition"
              >
                <Store className="h-4 w-4 text-purple-700" />
                Explore Demo Storefront
              </Link>
            </div>
            <div className="flex flex-wrap items-center gap-6 pt-3 text-xs text-slate-500 font-medium">
              <span className="inline-flex items-center gap-1.5">
                <Check className="h-4 w-4 text-emerald-600" /> No coding required
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Check className="h-4 w-4 text-emerald-600" /> Paystack & Bank Transfer ready
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Check className="h-4 w-4 text-emerald-600" /> Works on every phone
              </span>
            </div>
          </div>

          {/* Interactive Visual Preview Card */}
          <div className="lg:col-span-6">
            <div className="relative rounded-3xl bg-gradient-to-br from-purple-900 via-purple-800 to-violet-700 p-6 sm:p-8 text-white shadow-2xl shadow-purple-200/80">
              <div className="flex items-center justify-between pb-5 border-b border-white/15">
                <div>
                  <p className="text-xs uppercase tracking-wider text-purple-200 font-semibold">
                    Live Workspace Preview
                  </p>
                  <p className="text-lg font-bold mt-0.5">LuxeAura Boutique</p>
                </div>
                <span className="px-3 py-1 rounded-full bg-emerald-400/20 text-emerald-200 text-xs font-semibold">
                  ● Store Live
                </span>
              </div>

              <div className="grid grid-cols-2 gap-3 my-5">
                <div className="rounded-2xl bg-white/10 backdrop-blur p-4">
                  <p className="text-xs text-purple-200">Monthly Revenue</p>
                  <p className="text-2xl font-extrabold mt-1">$12,480</p>
                  <p className="text-[11px] text-emerald-300 mt-0.5">+28% vs last month</p>
                </div>
                <div className="rounded-2xl bg-white/10 backdrop-blur p-4">
                  <p className="text-xs text-purple-200">Orders Fulfilled</p>
                  <p className="text-2xl font-extrabold mt-1">184</p>
                  <p className="text-[11px] text-purple-200 mt-0.5">WhatsApp • IG • Web</p>
                </div>
              </div>

              <div className="space-y-2.5">
                {[
                  { id: "OF-2026-9A2F", name: "Amara Okafor", chan: "WhatsApp", amt: "$130.00", status: "PAID" },
                  { id: "OF-2026-4C8B", name: "Chloe Bennett", chan: "Instagram", amt: "$106.00", status: "SHIPPED" },
                  { id: "OF-2026-7E1D", name: "Sofia Alvarez", chan: "Storefront", amt: "$150.20", status: "PAID" },
                ].map((row) => (
                  <div
                    key={row.id}
                    className="flex items-center justify-between rounded-xl bg-white/10 px-4 py-2.5 text-xs"
                  >
                    <div>
                      <p className="font-semibold text-white">{row.name}</p>
                      <p className="text-purple-200 text-[11px]">
                        {row.id} • {row.chan}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="font-bold text-white">{row.amt}</p>
                      <span className="text-[10px] px-2 py-0.5 rounded-full bg-emerald-400/20 text-emerald-200 font-semibold">
                        {row.status}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Features Grid */}
      <section id="features" className="py-20 bg-slate-50/70 border-y border-slate-100">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center max-w-2xl mx-auto mb-14">
            <p className="text-xs font-bold uppercase tracking-widest text-purple-700">
              Everything You Need
            </p>
            <h2 className="text-3xl sm:text-4xl font-extrabold text-slate-900 mt-2">
              Designed for modern social commerce sellers
            </h2>
            <p className="text-slate-600 mt-3 text-sm sm:text-base">
              Replace spreadsheets, scattered screenshots, and manual receipts with one clean system.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {FEATURES.map((f) => {
              const Icon = f.icon;
              return (
                <div
                  key={f.title}
                  className="bg-white rounded-2xl border border-slate-200/80 p-6 shadow-xs hover:shadow-md hover:border-purple-200 transition"
                >
                  <div className={`h-11 w-11 rounded-xl ${f.color} flex items-center justify-center mb-4`}>
                    <Icon className="h-5 w-5" />
                  </div>
                  <h3 className="text-base font-bold text-slate-900">{f.title}</h3>
                  <p className="text-sm text-slate-600 mt-2 leading-relaxed">{f.desc}</p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* How It Works */}
      <section id="how-it-works" className="py-20 bg-white">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-12">
            <p className="text-xs font-bold uppercase tracking-widest text-purple-700">
              Launch in 3 Minutes
            </p>
            <h2 className="text-3xl font-extrabold text-slate-900 mt-2">How OrderFlow works</h2>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
            {[
              {
                step: "01",
                icon: Package,
                title: "Upload your products",
                desc: "Add photos, prices, discounts, variations, and stock levels in minutes.",
              },
              {
                step: "02",
                icon: MessageCircle,
                title: "Share your storefront link",
                desc: "Drop your custom store link in Instagram bios, WhatsApp status, or DMs.",
              },
              {
                step: "03",
                icon: FileText,
                title: "Get paid & ship faster",
                desc: "Collect Paystack or transfer payments, send receipts, and dispatch with tracking.",
              },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <div key={item.step} className="text-center space-y-3">
                  <div className="h-14 w-14 rounded-2xl bg-purple-50 text-purple-700 mx-auto flex items-center justify-center font-bold relative">
                    <Icon className="h-6 w-6" />
                    <span className="absolute -top-2 -right-2 h-6 w-6 rounded-full bg-purple-700 text-white text-[11px] flex items-center justify-center font-bold">
                      {item.step}
                    </span>
                  </div>
                  <h3 className="font-bold text-slate-900 text-base">{item.title}</h3>
                  <p className="text-sm text-slate-600">{item.desc}</p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Pricing */}
      <section id="pricing" className="py-20 bg-slate-50/70 border-t border-slate-100">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center max-w-2xl mx-auto mb-14">
            <p className="text-xs font-bold uppercase tracking-widest text-purple-700">Pricing</p>
            <h2 className="text-3xl sm:text-4xl font-extrabold text-slate-900 mt-2">
              Simple plans that grow with your store
            </h2>
            <p className="text-slate-600 mt-2 text-sm">
              Start free with zero risk. Upgrade anytime via Paystack as your sales take off.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {PLANS.map((plan) => (
              <div
                key={plan.name}
                className={`rounded-3xl p-7 flex flex-col justify-between bg-white border ${
                  plan.popular
                    ? "border-purple-600 ring-2 ring-purple-600/20 shadow-xl shadow-purple-100 relative"
                    : "border-slate-200/80 shadow-xs"
                }`}
              >
                {plan.popular && (
                  <span className="absolute -top-3.5 left-1/2 -translate-x-1/2 px-3.5 py-1 rounded-full bg-purple-700 text-white text-xs font-bold">
                    Most Popular
                  </span>
                )}
                <div>
                  <h3 className="text-lg font-bold text-slate-900">{plan.name}</h3>
                  <p className="text-xs text-slate-500 mt-1">{plan.desc}</p>
                  <div className="mt-5 flex items-baseline gap-1">
                    <span className="text-4xl font-extrabold text-slate-900">{plan.price}</span>
                    <span className="text-sm text-slate-500">{plan.period}</span>
                  </div>
                  <ul className="mt-6 space-y-2.5 text-sm text-slate-600">
                    {plan.features.map((feat) => (
                      <li key={feat} className="flex items-start gap-2">
                        <Check className="h-4 w-4 text-purple-700 shrink-0 mt-0.5" />
                        <span>{feat}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <Link
                  to="/register"
                  className={`mt-8 w-full py-3 rounded-xl text-center text-sm font-semibold transition ${
                    plan.popular
                      ? "bg-purple-700 hover:bg-purple-800 text-white shadow-sm"
                      : "bg-slate-100 hover:bg-purple-50 hover:text-purple-800 text-slate-800"
                  }`}
                >
                  {plan.cta}
                </Link>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="bg-white border-t border-slate-100 py-10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-500">
          <div className="flex items-center gap-2">
            <img src="/orderflow-icon.png" alt="OrderFlow" className="h-7 w-7 rounded-lg object-contain" />
            <span className="font-bold text-slate-800">OrderFlow</span>
            <span>— Social Commerce OS</span>
          </div>
          <div className="flex flex-wrap items-center gap-5">
            <Link to="/store/luxeaura-boutique" className="hover:text-purple-700">Demo Store</Link>
            <Link to="/track" className="hover:text-purple-700">Track Order</Link>
            <Link to="/terms" className="hover:text-purple-700">Terms</Link>
            <Link to="/privacy" className="hover:text-purple-700">Privacy</Link>
            <a href="mailto:support@orderflow.app" className="hover:text-purple-700">Support</a>
            <Link to="/login" className="hover:text-purple-700">Seller Login</Link>
            <Link to="/register" className="hover:text-purple-700 font-semibold text-purple-700">
              Start Free
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
