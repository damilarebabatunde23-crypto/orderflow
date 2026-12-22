import React from "react";
import { Sparkles } from "lucide-react";
import { ThemeToggle } from "@/components/shared/ThemeToggle";

export function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen flex bg-slate-50 dark:bg-[#070B19]">
      {/* Deep Navy + Purple/Violet Brand Panel */}
      <div className="hidden lg:flex lg:w-[46%] bg-gradient-to-br from-[#0B132B] via-[#1B1446] to-[#4C1D95] text-white p-12 flex-col justify-between relative overflow-hidden">
        <div className="flex items-center gap-3">
          <img
            src="/orderflow-icon.png"
            alt="OrderFlow NG"
            className="h-10 w-10 rounded-xl bg-white p-0.5 object-contain shadow-md"
          />
          <div>
            <span className="text-xl font-extrabold tracking-tight block leading-none">
              OrderFlow NG
            </span>
            <span className="text-xs text-violet-300 font-medium">
              Sell smarter. Manage better.
            </span>
          </div>
        </div>

        <div className="max-w-md space-y-6">
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white/10 border border-white/15 text-violet-200 text-xs font-semibold">
            <Sparkles className="h-3.5 w-3.5" />
            Built for Nigerian Social-Commerce Vendors
          </div>
          <h1 className="text-4xl font-extrabold leading-tight tracking-tight">
            Run your storefront, orders, deliveries &amp; real profit in one workspace.
          </h1>
          <p className="text-slate-300 text-sm leading-relaxed">
            Designed for fashion vendors, food businesses, perfume &amp; cosmetics brands, and
            electronics sellers across Nigeria — with Naira accounting, Paystack verification,
            role-based staff permissions, and mobile-first storefronts.
          </p>
        </div>

        <div className="flex items-center justify-between text-xs text-slate-400">
          <span>OrderFlow NG • Multi-Tenant SaaS</span>
          <span>NGN ₦ • Africa/Lagos</span>
        </div>
      </div>

      {/* Form Area */}
      <div className="flex-1 flex flex-col">
        <div className="h-16 px-6 flex items-center justify-between lg:justify-end">
          <div className="flex items-center gap-2.5 lg:hidden">
            <img
              src="/orderflow-icon.png"
              alt="OrderFlow NG"
              className="h-8 w-8 rounded-lg object-contain"
            />
            <span className="font-extrabold text-slate-900 dark:text-white">OrderFlow NG</span>
          </div>
          <ThemeToggle />
        </div>
        <div className="flex-1 flex items-center justify-center p-6 sm:p-10">{children}</div>
      </div>
    </div>
  );
}
