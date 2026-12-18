import React from "react";
import { Link } from "react-router-dom";

export function LegalPage({ type = "terms" }) {
  const isPrivacy = type === "privacy";

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      <header className="bg-white border-b border-slate-200/80">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between">
          <Link to="/" className="flex items-center gap-2.5">
            <img
              src="/orderflow-icon.png"
              alt="OrderFlow"
              className="h-8 w-8 rounded-lg object-contain"
            />
            <span className="font-bold text-slate-900">OrderFlow</span>
          </Link>
          <Link to="/" className="text-xs font-semibold text-purple-700 hover:underline">
            ← Back to Home
          </Link>
        </div>
      </header>

      <main className="flex-1 max-w-4xl w-full mx-auto px-4 sm:px-6 py-12">
        <div className="bg-white rounded-2xl border border-slate-200/80 p-8 sm:p-10 space-y-6 shadow-xs">
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-purple-700">
              OrderFlow Legal
            </p>
            <h1 className="text-3xl font-extrabold text-slate-900 mt-1">
              {isPrivacy ? "Privacy Policy" : "Terms of Service"}
            </h1>
            <p className="text-xs text-slate-500 mt-1">Last updated: December 2026</p>
          </div>

          {isPrivacy ? (
            <div className="space-y-4 text-sm text-slate-600 leading-relaxed">
              <p>
                OrderFlow (&quot;we&quot;, &quot;our&quot;, &quot;us&quot;) respects your privacy and
                protects the personal and business data you entrust to our social commerce platform.
              </p>
              <h2 className="text-base font-bold text-slate-900">1. Information We Collect</h2>
              <p>
                We collect account registration details (name, email, phone, business name), product
                catalogues, order records, customer contact details entered by sellers or buyers at
                checkout, and payment transaction references processed via authorized payment
                gateways such as Paystack.
              </p>
              <h2 className="text-base font-bold text-slate-900">2. Data Isolation & Security</h2>
              <p>
                Each business workspace on OrderFlow is strictly isolated. We do not sell your
                customer lists or order data, and we never scrape or access private WhatsApp or
                Instagram messages without official, authorized Meta Business API credentials.
              </p>
              <h2 className="text-base font-bold text-slate-900">3. Payment Processing</h2>
              <p>
                Online card and bank payments are processed securely by licensed payment providers
                (such as Paystack). OrderFlow does not store raw card numbers or CVV codes.
              </p>
              <h2 className="text-base font-bold text-slate-900">4. Contact Us</h2>
              <p>
                For privacy requests or data deletion inquiries, contact{" "}
                <a href="mailto:support@orderflow.app" className="text-purple-700 font-semibold hover:underline">
                  support@orderflow.app
                </a>
                .
              </p>
            </div>
          ) : (
            <div className="space-y-4 text-sm text-slate-600 leading-relaxed">
              <p>
                By creating a store or placing an order through OrderFlow, you agree to these Terms
                of Service.
              </p>
              <h2 className="text-base font-bold text-slate-900">1. Platform Role</h2>
              <p>
                OrderFlow provides software tools for independent social media sellers to manage
                catalogues, orders, customers, receipts, and payments. Each independent seller is
                solely responsible for product quality, pricing, taxes, shipping, and refunds.
              </p>
              <h2 className="text-base font-bold text-slate-900">2. Subscriptions & Billing</h2>
              <p>
                Sellers may start on the free Starter plan and upgrade to paid plans (Growth or
                Scale) billed monthly via Paystack. Plan limits apply to active products, monthly
                orders, and team seats. You may cancel or switch plans at any time from Settings.
              </p>
              <h2 className="text-base font-bold text-slate-900">3. Acceptable Use</h2>
              <p>
                Sellers may not use OrderFlow to sell illegal, counterfeit, or prohibited goods. We
                reserve the right to suspend accounts that violate platform policies or receive
                verified fraud reports.
              </p>
              <h2 className="text-base font-bold text-slate-900">4. Support & Disputes</h2>
              <p>
                For platform support or merchant complaints, email{" "}
                <a href="mailto:support@orderflow.app" className="text-purple-700 font-semibold hover:underline">
                  support@orderflow.app
                </a>
                .
              </p>
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
