import React, { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ArrowRight, Lock, Mail, Sparkles } from "lucide-react";
import { useAuth } from "../context/AuthContext";

export function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const isDev = import.meta.env.DEV;
  const [email, setEmail] = useState(isDev ? "seller@orderflow.app" : "");
  const [password, setPassword] = useState(isDev ? "SellerPass123!" : "");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const user = await login(email, password);
      if (user.role === "PLATFORM_ADMIN") {
        navigate("/admin");
      } else {
        navigate("/dashboard");
      }
    } catch (err) {
      setError(err.response?.data?.detail || "Invalid email or password.");
    } finally {
      setLoading(false);
    }
  };

  const quickFill = (demoEmail, demoPass) => {
    setEmail(demoEmail);
    setPassword(demoPass);
  };

  return (
    <div className="min-h-screen bg-white flex">
      {/* Left branding panel */}
      <div className="hidden lg:flex lg:w-1/2 bg-gradient-to-br from-purple-900 via-purple-800 to-violet-700 text-white p-12 flex-col justify-between">
        <div className="flex items-center gap-3">
          <img
            src="/orderflow-icon.png"
            alt="OrderFlow"
            className="h-10 w-10 rounded-xl bg-white p-0.5 object-contain shadow-sm"
          />
          <span className="text-xl font-bold tracking-tight">OrderFlow</span>
        </div>

        <div className="max-w-md space-y-6">
          <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-white/10 text-purple-100 text-xs font-medium">
            <Sparkles className="h-3.5 w-3.5" />
            Built for WhatsApp, Instagram & Online Sellers
          </div>
          <h1 className="text-4xl font-bold leading-tight">
            Turn social media chats into organized, paid orders.
          </h1>
          <p className="text-purple-100/90 text-base leading-relaxed">
            Manage your product catalogue, share instant storefront links, track WhatsApp &
            Instagram orders, generate PDF receipts, and monitor revenue in one clean workspace.
          </p>
        </div>

        <div className="flex items-center justify-between text-xs text-purple-200/80">
          <span>OrderFlow SaaS Platform</span>
          <Link to="/store/luxeaura-boutique" className="underline hover:text-white">
            Preview Demo Storefront →
          </Link>
        </div>
      </div>

      {/* Right login form */}
      <div className="flex-1 flex items-center justify-center p-6 sm:p-12">
        <div className="w-full max-w-md space-y-8">
          <div>
            <h2 className="text-2xl font-bold text-slate-900">Sign in to OrderFlow</h2>
            <p className="mt-1.5 text-sm text-slate-500">
              Manage your store, orders, customers, and payments.
            </p>
          </div>

          {error && (
            <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-sm text-rose-700">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1.5">
                Email Address
              </label>
              <div className="relative">
                <Mail className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-200 focus:border-purple-600 focus:ring-2 focus:ring-purple-100 outline-none text-sm"
                  placeholder="you@store.com"
                />
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1.5">
                Password
              </label>
              <div className="relative">
                <Lock className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-200 focus:border-purple-600 focus:ring-2 focus:ring-purple-100 outline-none text-sm"
                  placeholder="••••••••"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full py-2.5 px-4 rounded-xl bg-purple-700 hover:bg-purple-800 text-white font-semibold text-sm shadow-sm shadow-purple-200 flex items-center justify-center gap-2 transition disabled:opacity-60"
            >
              {loading ? "Signing in..." : "Sign In"}
              <ArrowRight className="h-4 w-4" />
            </button>
          </form>

          {/* Demo account quick-switchers (development only) */}
          {isDev && (
            <div className="rounded-2xl bg-slate-50 border border-slate-200/80 p-4 space-y-2.5">
              <p className="text-xs font-semibold text-slate-600 uppercase tracking-wider">
                Demo Accounts (Local Dev Only)
              </p>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => quickFill("seller@orderflow.app", "SellerPass123!")}
                  className="text-left p-2.5 rounded-xl bg-white border border-slate-200 hover:border-purple-400 transition"
                >
                  <p className="text-xs font-semibold text-slate-900">Business Owner</p>
                  <p className="text-[11px] text-slate-500 truncate">LuxeAura Boutique</p>
                </button>
                <button
                  type="button"
                  onClick={() => quickFill("admin@orderflow.app", "AdminPass123!")}
                  className="text-left p-2.5 rounded-xl bg-white border border-slate-200 hover:border-purple-400 transition"
                >
                  <p className="text-xs font-semibold text-purple-800">Platform Admin</p>
                  <p className="text-[11px] text-slate-500 truncate">admin@orderflow.app</p>
                </button>
              </div>
            </div>
          )}

          <p className="text-center text-sm text-slate-500">
            New to OrderFlow?{" "}
            <Link to="/register" className="font-semibold text-purple-700 hover:text-purple-800">
              Create your store
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
