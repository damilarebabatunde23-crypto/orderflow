import { useState } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowRight,
  BarChart3,
  Boxes,
  Check,
  ChevronDown,
  CreditCard,
  Mail,
  MessageCircle,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Star,
  Store,
  Truck,
} from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { ThemeToggle } from "@/components/shared/ThemeToggle";
import { apiClient } from "@/lib/apiClient";
import { formatMoney } from "@/lib/utils";
import type { PaginatedResponse, SubscriptionPlanItem } from "@/types/api";

const FEATURES = [
  {
    icon: Store,
    title: "Mobile-First Online Storefront",
    description:
      "Get your own orderflow.ng/store/your-brand link with instant search, variations, cart, and guest checkout.",
  },
  {
    icon: ShoppingBag,
    title: "Complete Order Lifecycle",
    description:
      "Manage WhatsApp, Instagram, TikTok, and Storefront orders from New Order to Delivered with PDF receipts & packing slips.",
  },
  {
    icon: CreditCard,
    title: "Verified Payments & Transfers",
    description:
      "Accept Paystack online payments with HMAC webhook security, COD, and manual bank-transfer confirmation.",
  },
  {
    icon: Boxes,
    title: "Inventory & Margin Control",
    description:
      "Track purchase cost (COGS), selling price, multi-image uploads, low-stock alerts, and immutable stock movements.",
  },
  {
    icon: Truck,
    title: "Dispatch & Proof of Delivery",
    description:
      "Assign in-house riders or GIG/Kwik/Gokada couriers and capture delivery confirmation photos directly from mobile.",
  },
  {
    icon: BarChart3,
    title: "Real Profit & Loss Analytics",
    description:
      "See actual net profit after COGS, packaging, rider payouts, ads, and gateway fees — not just top-line sales.",
  },
];

const PROBLEMS = [
  "Lost orders buried inside hundreds of WhatsApp and Instagram DMs",
  "Unverified bank transfer alerts and forgotten unpaid balances",
  "Manual stock counts that cause accidental overselling",
  "Messy delivery coordination across riders and couriers",
  "No clear visibility into actual net profit after ads & packaging",
  "Forgotten follow-ups with loyal repeat buyers",
];

const STEPS = [
  { step: "01", title: "Create your business account", description: "Sign up in minutes and configure your workspace, Nigerian state, and brand logo." },
  { step: "02", title: "Add your products", description: "Upload photos directly from your phone with selling prices, cost prices, and variations." },
  { step: "03", title: "Share your online store", description: "Drop your unique orderflow.ng/store/your-brand link into your IG bio and WhatsApp status." },
  { step: "04", title: "Receive customer orders", description: "Buyers order as guests with zero registration required, or paste chat DMs in one click." },
  { step: "05", title: "Manage deliveries and payments", description: "Verify transfers or Paystack webhooks, assign riders, and collect delivery proof photos." },
  { step: "06", title: "Monitor your business performance", description: "Track real gross & net profit, top-selling products, and download CSV/PDF reports." },
];

const TESTIMONIALS = [
  {
    quote:
      "Before OrderFlow NG, I lost track of bank transfers in WhatsApp chats. Now every order, rider, and daily profit is crystal clear.",
    author: "Lara Adeyemi",
    business: "Lara's Fashion NG · Lagos",
  },
  {
    quote:
      "Knowing our exact net profit after packaging, Instagram ads, and dispatch riders doubled how smartly we restock perfumes.",
    author: "Kemi Ogunleye",
    business: "Kemi Scents · Abuja",
  },
  {
    quote:
      "My riders only see the deliveries assigned to them and upload proof photos at the buyer's gate. Total peace of mind!",
    author: "Chidi Okafor",
    business: "Apex Gadgets · Port Harcourt",
  },
];

const FAQS = [
  {
    q: "Do my customers need to register before buying from my storefront?",
    a: "No! Your customers simply tap your link, add items to cart, choose delivery or pickup, and check out as guests in seconds.",
  },
  {
    q: "Can I use OrderFlow NG for Instagram and WhatsApp orders too?",
    a: "Yes. Use our Smart DM Paste tool to turn raw WhatsApp or Instagram chats into structured orders with automatic stock deduction and PDF receipts.",
  },
  {
    q: "How does bank transfer and Paystack payment verification work?",
    a: "Paystack transactions are verified cryptographically via HMAC-SHA512 webhooks. Customer bank-transfer notifications stay PENDING until you confirm the alert in your bank app.",
  },
  {
    q: "Is WhatsApp Business Cloud API supported?",
    a: "Yes, when your Meta Business account is approved, you can connect your encrypted access token. Until then, OrderFlow NG provides transparent one-tap wa.me share links.",
  },
];

export function LandingPage() {
  const [openFaq, setOpenFaq] = useState<number>(0);
  const [contactEmail, setContactEmail] = useState("");
  const [contactMsg, setContactMsg] = useState("");

  const plansQuery = useQuery({
    queryKey: ["public-landing-plans"],
    queryFn: async () => {
      const { data } = await apiClient.get<
        PaginatedResponse<SubscriptionPlanItem> | SubscriptionPlanItem[]
      >("/subscription-plans/");
      return Array.isArray(data) ? data : data.results;
    },
  });

  const plans = plansQuery.data || [];

  return (
    <div className="min-h-screen bg-[#FFFFFF] dark:bg-[#11111F] text-[#17172F] dark:text-[#F7F7FA]">
      {/* Sticky Navigation Bar */}
      <header className="sticky top-0 z-40 bg-white/90 dark:bg-[#11111F]/90 backdrop-blur-md border-b border-[#E6E4F2] dark:border-[#2A2A4D]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
          <Link to="/" className="flex items-center gap-2.5">
            <img
              src="/orderflow-icon.png"
              alt="OrderFlow NG"
              className="h-9 w-9 rounded-xl bg-white p-0.5 object-contain shadow-xs"
            />
            <div className="leading-tight">
              <span className="font-extrabold text-base tracking-tight block">
                OrderFlow NG
              </span>
              <span className="text-[10px] font-semibold text-[#6C4CF1] hidden sm:block">
                Sell smarter. Manage better.
              </span>
            </div>
          </Link>

          <nav className="hidden md:flex items-center gap-7 text-xs font-bold text-slate-600 dark:text-slate-300">
            <a href="#features" className="hover:text-[#6C4CF1] transition">
              Features
            </a>
            <a href="#how-it-works" className="hover:text-[#6C4CF1] transition">
              How It Works
            </a>
            <a href="#pricing" className="hover:text-[#6C4CF1] transition">
              Pricing
            </a>
            <a href="#faq" className="hover:text-[#6C4CF1] transition">
              FAQ
            </a>
            <a href="#contact" className="hover:text-[#6C4CF1] transition">
              Contact
            </a>
          </nav>

          <div className="flex items-center gap-2">
            <ThemeToggle />
            <Button asChild variant="ghost" size="sm" className="hidden sm:inline-flex">
              <Link to="/login">Sign In</Link>
            </Button>
            <Button asChild size="sm" className="bg-[#6C4CF1] hover:bg-[#5A3BD8] text-white">
              <Link to="/register">Start Free Trial</Link>
            </Button>
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <section className="relative overflow-hidden bg-gradient-to-b from-[#EEE9FF]/70 via-white to-white dark:from-[#17172F] dark:via-[#11111F] dark:to-[#11111F]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-16 pb-20 lg:pt-24 lg:pb-28 grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
          <div className="lg:col-span-6 space-y-6">
            <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#EEE9FF] dark:bg-[#261F4D] text-[#6C4CF1] text-xs font-bold">
              <Sparkles className="h-3.5 w-3.5" />
              Built for Nigerian Social-Commerce Vendors
            </div>

            <h1 className="text-4xl sm:text-5xl lg:text-6xl font-extrabold tracking-tight leading-[1.08] text-[#17172F] dark:text-white">
              Your Business Deserves More Than WhatsApp Chats.
            </h1>

            <p className="text-base sm:text-lg text-slate-600 dark:text-slate-300 leading-relaxed max-w-xl">
              Manage your products, orders, customers, deliveries and profits from one powerful
              business platform.
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <Button
                asChild
                size="lg"
                className="bg-[#6C4CF1] hover:bg-[#5A3BD8] text-white shadow-lg shadow-[#6C4CF1]/25"
              >
                <Link to="/register">
                  Start Your Free Trial
                  <ArrowRight className="h-4 w-4" />
                </Link>
              </Button>
              <Button asChild size="lg" variant="outline">
                <a href="#how-it-works">See How It Works</a>
              </Button>
            </div>

            <div className="flex flex-wrap items-center gap-6 pt-3 text-xs font-semibold text-slate-500 dark:text-slate-400">
              <span className="inline-flex items-center gap-1.5">
                <ShieldCheck className="h-4 w-4 text-emerald-500" />
                14-day free trial
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Check className="h-4 w-4 text-emerald-500" />
                No credit card required
              </span>
              <span className="inline-flex items-center gap-1.5">
                <MessageCircle className="h-4 w-4 text-[#6C4CF1]" />
                WhatsApp &amp; IG ready
              </span>
            </div>
          </div>

          {/* Interactive Product Preview Card */}
          <div className="lg:col-span-6">
            <div className="rounded-3xl border border-[#E6E4F2] dark:border-[#2A2A4D] bg-[#17172F] p-5 sm:p-7 text-white shadow-2xl shadow-[#17172F]/20 space-y-5">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-[11px] uppercase tracking-wider text-violet-300 font-bold">
                    Live Operations Snapshot
                  </p>
                  <p className="text-lg font-extrabold">Lara&apos;s Fashion NG</p>
                </div>
                <Badge className="bg-emerald-500/20 text-emerald-300 ring-emerald-500/30">
                  ● Store Live
                </Badge>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                {[
                  { label: "Today's Sales", value: "₦245,000", note: "+18% vs avg" },
                  { label: "Net Profit", value: "₦98,400", note: "40.1% margin" },
                  { label: "Pending Dispatch", value: "6 Orders", note: "2 riders out" },
                ].map((stat) => (
                  <div
                    key={stat.label}
                    className="rounded-2xl bg-white/5 border border-white/10 p-3.5"
                  >
                    <p className="text-[11px] text-slate-300">{stat.label}</p>
                    <p className="text-base sm:text-lg font-extrabold mt-1">{stat.value}</p>
                    <p className="text-[10px] text-emerald-300 font-semibold mt-0.5">
                      {stat.note}
                    </p>
                  </div>
                ))}
              </div>

              <div className="rounded-2xl bg-white/5 border border-white/10 p-4 space-y-2.5 text-xs">
                {[
                  { id: "OF-202612-A8B2", buyer: "Chioma Okafor", status: "DELIVERED", amt: "₦121,000" },
                  { id: "OF-202612-C4D9", buyer: "Zainab Ibrahim", status: "OUT FOR DELIVERY", amt: "₦53,500" },
                  { id: "OF-202612-F1E7", buyer: "Tunde Bakare", status: "PAYMENT VERIFIED", amt: "₦45,000" },
                ].map((o) => (
                  <div
                    key={o.id}
                    className="flex items-center justify-between py-1.5 border-b border-white/10 last:border-0"
                  >
                    <div>
                      <p className="font-bold">{o.buyer}</p>
                      <p className="text-[10px] text-slate-400 font-mono">{o.id}</p>
                    </div>
                    <div className="text-right">
                      <p className="font-extrabold">{o.amt}</p>
                      <p className="text-[10px] text-violet-300 font-semibold">{o.status}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Problem Section */}
      <section className="py-16 bg-white dark:bg-[#11111F] border-b border-[#E6E4F2] dark:border-[#2A2A4D]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
          <div className="text-center max-w-2xl mx-auto space-y-2">
            <Badge variant="danger">The Problem</Badge>
            <h2 className="text-3xl font-extrabold tracking-tight">
              Running a growing shop inside chat apps breaks down fast
            </h2>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {PROBLEMS.map((prob) => (
              <div
                key={prob}
                className="rounded-2xl border border-rose-200/70 dark:border-rose-900/50 bg-rose-50/40 dark:bg-rose-950/15 p-4 text-xs sm:text-sm font-semibold text-slate-800 dark:text-slate-200"
              >
                {prob}
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Features Section */}
      <section id="features" className="py-20 bg-[#F7F7FA] dark:bg-[#17172F]/40">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-12">
          <div className="text-center max-w-2xl mx-auto space-y-3">
            <Badge variant="default">Platform Features</Badge>
            <h2 className="text-3xl sm:text-4xl font-extrabold tracking-tight">
              Built around how you actually sell
            </h2>
            <p className="text-sm sm:text-base text-slate-500 dark:text-slate-400">
              Replace messy DMs, spreadsheets, and missed bank alerts with one connected operating
              system.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {FEATURES.map((f) => {
              const Icon = f.icon;
              return (
                <Card
                  key={f.title}
                  className="hover:border-[#6C4CF1]/50 transition-all hover:shadow-md"
                >
                  <CardContent className="p-6 space-y-3">
                    <div className="h-11 w-11 rounded-2xl bg-[#EEE9FF] dark:bg-[#261F4D] text-[#6C4CF1] flex items-center justify-center">
                      <Icon className="h-5 w-5" />
                    </div>
                    <h3 className="text-base font-extrabold">{f.title}</h3>
                    <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 leading-relaxed">
                      {f.description}
                    </p>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        </div>
      </section>

      {/* How It Works */}
      <section id="how-it-works" className="py-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-12">
          <div className="text-center max-w-xl mx-auto space-y-3">
            <Badge variant="default">How It Works</Badge>
            <h2 className="text-3xl font-extrabold tracking-tight">From signup to real profit in 6 steps</h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {STEPS.map((s) => (
              <div
                key={s.step}
                className="rounded-3xl border border-[#E6E4F2] dark:border-[#2A2A4D] bg-white dark:bg-[#17172F] p-7 space-y-3"
              >
                <span className="inline-block text-2xl font-extrabold text-[#6C4CF1] font-mono">
                  {s.step}
                </span>
                <h3 className="text-lg font-extrabold">{s.title}</h3>
                <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
                  {s.description}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Dynamic Database-Driven Pricing Plans */}
      <section id="pricing" className="py-20 bg-[#F7F7FA] dark:bg-[#17172F]/40">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-12">
          <div className="text-center max-w-2xl mx-auto space-y-3">
            <Badge variant="default">Transparent Pricing</Badge>
            <h2 className="text-3xl sm:text-4xl font-extrabold tracking-tight">
              Simple Naira plans that grow with you
            </h2>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              Start free for 14 days. Upgrade, downgrade, or cancel anytime.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
            {plans.length === 0 ? (
              <p className="col-span-full text-center text-xs text-slate-500">
                Loading live subscription plans...
              </p>
            ) : (
              plans.map((p) => {
                const featured = p.slug === "business";
                return (
                  <Card
                    key={p.id}
                    className={
                      featured
                        ? "border-[#6C4CF1] ring-2 ring-[#6C4CF1]/20 shadow-lg"
                        : ""
                    }
                  >
                    <CardContent className="p-6 space-y-4">
                      <div className="flex items-center justify-between">
                        <h3 className="font-extrabold text-base">{p.name}</h3>
                        {featured && <Badge variant="default">Popular</Badge>}
                      </div>
                      <p className="text-2xl font-extrabold">
                        {formatMoney(p.price_monthly, p.currency || "NGN")}
                        <span className="text-xs font-medium text-slate-400"> / mo</span>
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400 min-h-8">
                        {p.description}
                      </p>
                      <ul className="space-y-2 text-xs text-slate-600 dark:text-slate-300">
                        <li className="flex items-center gap-2">
                          <Check className="h-3.5 w-3.5 text-emerald-500" />
                          {p.max_products} products
                        </li>
                        <li className="flex items-center gap-2">
                          <Check className="h-3.5 w-3.5 text-emerald-500" />
                          {p.max_orders_per_month} orders / month
                        </li>
                        <li className="flex items-center gap-2">
                          <Check className="h-3.5 w-3.5 text-emerald-500" />
                          {p.max_staff} team members
                        </li>
                      </ul>
                      <Button
                        asChild
                        className="w-full"
                        variant={featured ? "default" : "outline"}
                      >
                        <Link to="/register">Start Free Trial</Link>
                      </Button>
                    </CardContent>
                  </Card>
                );
              })
            )}
          </div>
        </div>
      </section>

      {/* Testimonials */}
      <section className="py-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-12">
          <div className="text-center max-w-xl mx-auto space-y-3">
            <Badge variant="default">Vendor Stories</Badge>
            <h2 className="text-3xl font-extrabold tracking-tight">
              Loved by growing Nigerian brands
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {TESTIMONIALS.map((t) => (
              <Card key={t.author}>
                <CardContent className="p-6 space-y-4">
                  <div className="flex gap-1 text-amber-400">
                    {[1, 2, 3, 4, 5].map((i) => (
                      <Star key={i} className="h-4 w-4 fill-current" />
                    ))}
                  </div>
                  <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                    &ldquo;{t.quote}&rdquo;
                  </p>
                  <div>
                    <p className="text-xs font-extrabold">{t.author}</p>
                    <p className="text-[11px] text-slate-400">{t.business}</p>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      </section>

      {/* FAQ Accordion */}
      <section id="faq" className="py-20 bg-[#F7F7FA] dark:bg-[#17172F]/40">
        <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
          <div className="text-center space-y-2">
            <Badge variant="default">FAQ</Badge>
            <h2 className="text-3xl font-extrabold tracking-tight">Frequently Asked Questions</h2>
          </div>

          <div className="space-y-3">
            {FAQS.map((item, idx) => {
              const isOpen = openFaq === idx;
              return (
                <div
                  key={item.q}
                  className="rounded-2xl border border-[#E6E4F2] dark:border-[#2A2A4D] bg-white dark:bg-[#17172F] overflow-hidden"
                >
                  <button
                    type="button"
                    onClick={() => setOpenFaq(isOpen ? -1 : idx)}
                    className="w-full px-5 py-4 flex items-center justify-between text-left text-sm font-bold cursor-pointer"
                  >
                    <span>{item.q}</span>
                    <ChevronDown
                      className={`h-4 w-4 text-[#6C4CF1] transition-transform ${
                        isOpen ? "rotate-180" : ""
                      }`}
                    />
                  </button>
                  {isOpen && (
                    <div className="px-5 pb-4 text-xs sm:text-sm text-slate-500 dark:text-slate-400">
                      {item.a}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Contact Section */}
      <section id="contact" className="py-20">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="rounded-3xl bg-[#17172F] text-white p-8 sm:p-12 grid grid-cols-1 md:grid-cols-2 gap-8 items-center">
            <div className="space-y-3">
              <h2 className="text-2xl sm:text-3xl font-extrabold">Ready to sell smarter?</h2>
              <p className="text-xs sm:text-sm text-slate-300">
                Have questions about Paystack, custom domains, or migrating your catalog? Send our
                Lagos team a quick note.
              </p>
              <p className="inline-flex items-center gap-2 text-xs text-violet-300 font-semibold pt-2">
                <Mail className="h-4 w-4" />
                support@orderflow.ng
              </p>
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!contactEmail || !contactMsg) return;
                toast.success("Thanks! Our team will respond to your email shortly.");
                setContactEmail("");
                setContactMsg("");
              }}
              className="space-y-3"
            >
              <Input
                type="email"
                required
                value={contactEmail}
                onChange={(e) => setContactEmail(e.target.value)}
                placeholder="Your email address"
                className="bg-white/10 border-white/20 text-white placeholder:text-slate-400"
              />
              <textarea
                rows={3}
                required
                value={contactMsg}
                onChange={(e) => setContactMsg(e.target.value)}
                placeholder="How can we help your business?"
                className="w-full rounded-xl bg-white/10 border border-white/20 px-3.5 py-2 text-sm text-white placeholder:text-slate-400"
              />
              <Button type="submit" className="w-full bg-[#6C4CF1] hover:bg-[#5A3BD8] text-white">
                Send Message
              </Button>
            </form>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-[#E6E4F2] dark:border-[#2A2A4D] py-8">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-500">
          <div className="flex items-center gap-2">
            <img src="/orderflow-icon.png" alt="OrderFlow NG" className="h-6 w-6 rounded-lg" />
            <span className="font-bold text-[#17172F] dark:text-white">OrderFlow NG</span>
            <span>· Sell smarter. Manage better.</span>
          </div>
          <div className="flex items-center gap-5">
            <Link to="/track" className="hover:text-[#6C4CF1]">
              Track Order
            </Link>
            <Link to="/login" className="hover:text-[#6C4CF1]">
              Sign In
            </Link>
            <Link to="/register" className="hover:text-[#6C4CF1]">
              Start Free Trial
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
