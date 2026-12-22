import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  BarChart3,
  Download,
  FileSpreadsheet,
  FileText,
  TrendingDown,
  TrendingUp,
} from "lucide-react";
import { useAuth } from "@/app/AuthContext";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { extractApiError } from "@/lib/apiClient";
import { formatMoney } from "@/lib/utils";
import { downloadAuthenticatedReport, fetchProfitLossReport } from "@/features/expenses/api";
import { DATE_RANGE_PRESETS } from "@/features/expenses/schemas";

export function ReportsPage() {
  const { activeBusiness } = useAuth();
  const [range, setRange] = useState("30d");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [downloading, setDownloading] = useState("");

  const pnlQuery = useQuery({
    queryKey: ["profit-loss", activeBusiness?.id, range, dateFrom, dateTo],
    queryFn: () =>
      fetchProfitLossReport({
        range,
        date_from: dateFrom || undefined,
        date_to: dateTo || undefined,
      }),
    enabled: Boolean(activeBusiness) && (range !== "custom" || (Boolean(dateFrom) && Boolean(dateTo))),
  });

  const pnl = pnlQuery.data;
  const currency = pnl?.currency || activeBusiness?.currency || "NGN";

  const handleExport = async (format: "csv" | "pdf", type: string) => {
    const key = `${format}-${type}`;
    setDownloading(key);
    try {
      await downloadAuthenticatedReport(format, type, {
        range,
        date_from: dateFrom || undefined,
        date_to: dateTo || undefined,
      });
      toast.success(`Downloaded ${type.replace("_", " ")} ${format.toUpperCase()} report.`);
    } catch (err) {
      toast.error(extractApiError(err, "Report download failed."));
    } finally {
      setDownloading("");
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight">
            Profit &amp; Loss Statement &amp; Exports
          </h1>
          <p className="text-sm text-slate-500">
            Clearly separates billed revenue, verified cash received, unpaid invoices, COGS, and
            net operating profit.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={range}
            onChange={(e) => setRange(e.target.value)}
            className="h-10 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3 text-xs font-bold"
          >
            {DATE_RANGE_PRESETS.map((p) => (
              <option key={p.value} value={p.value}>
                {p.label}
              </option>
            ))}
          </select>
          {range === "custom" && (
            <>
              <Input
                type="date"
                value={dateFrom}
                onChange={(e) => setDateFrom(e.target.value)}
                className="w-36 h-10 text-xs"
              />
              <Input
                type="date"
                value={dateTo}
                onChange={(e) => setDateTo(e.target.value)}
                className="w-36 h-10 text-xs"
              />
            </>
          )}
          <Button
            variant="navy"
            disabled={downloading === "pdf-profit_loss"}
            onClick={() => handleExport("pdf", "profit_loss")}
          >
            <FileText className="h-4 w-4" />
            Export P&amp;L PDF
          </Button>
        </div>
      </div>

      {/* Key Cash vs Profit Reality Strip */}
      {pnl && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <Card>
            <CardHeader className="pb-2">
              <CardDescription>Billed Product Sales</CardDescription>
              <CardTitle className="text-xl">{formatMoney(pnl.product_sales, currency)}</CardTitle>
            </CardHeader>
            <CardContent className="text-xs text-slate-500">
              Total billed (incl. delivery): {formatMoney(pnl.total_billed_revenue, currency)}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-2">
              <CardDescription>Cash Received (Verified)</CardDescription>
              <CardTitle className="text-xl text-emerald-600">
                {formatMoney(pnl.cash_received, currency)}
              </CardTitle>
            </CardHeader>
            <CardContent className="text-xs text-slate-500">
              Refunds deducted: {formatMoney(pnl.refunds_total, currency)}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-2">
              <CardDescription>Unpaid Receivables</CardDescription>
              <CardTitle className="text-xl text-amber-600">
                {formatMoney(pnl.unpaid_receivables, currency)}
              </CardTitle>
            </CardHeader>
            <CardContent className="text-xs text-slate-500">
              Pending customer balances
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-2">
              <CardDescription>Net Operating Profit</CardDescription>
              <CardTitle
                className={`text-xl flex items-center gap-1.5 ${
                  pnl.net_operating_profit >= 0 ? "text-violet-600" : "text-rose-600"
                }`}
              >
                {pnl.net_operating_profit >= 0 ? (
                  <TrendingUp className="h-5 w-5" />
                ) : (
                  <TrendingDown className="h-5 w-5" />
                )}
                {formatMoney(pnl.net_operating_profit, currency)}
              </CardTitle>
            </CardHeader>
            <CardContent className="text-xs text-slate-500">
              Net margin: {pnl.net_margin_pct}%
            </CardContent>
          </Card>
        </div>
      )}

      {/* Detailed P&L Statement + Export Downloads */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <Card className="lg:col-span-2">
          <CardHeader>
            <div className="flex items-center gap-2">
              <BarChart3 className="h-5 w-5 text-violet-600" />
              <CardTitle className="text-base">Profit &amp; Loss Breakdown</CardTitle>
            </div>
            <CardDescription>
              {pnl ? `Period: ${pnl.date_from} to ${pnl.date_to}` : "Loading period statement..."}
            </CardDescription>
          </CardHeader>
          <CardContent>
            {!pnl ? (
              <p className="text-xs text-slate-500 py-6 text-center">Calculating financial report...</p>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
                {[
                  { label: "Product Sales (Net of Discounts)", val: pnl.product_sales, bold: true },
                  { label: "Less: Cost of Goods Sold (COGS)", val: -pnl.cogs, negative: true },
                  {
                    label: `Gross Profit (${pnl.gross_margin_pct}% margin)`,
                    val: pnl.gross_profit,
                    highlight: true,
                  },
                  {
                    label: `Delivery & Rider Expenses (incl. ${formatMoney(
                      pnl.expenses.rider_payout_costs,
                      currency
                    )} payouts)`,
                    val: -pnl.expenses.delivery_expenses,
                    negative: true,
                  },
                  { label: "Packaging & Branding Costs", val: -pnl.expenses.packaging_costs, negative: true },
                  { label: "Payment Gateway & Bank Fees", val: -pnl.expenses.gateway_fees, negative: true },
                  { label: "Advertising & Influencer Spend", val: -pnl.expenses.advertising_expenses, negative: true },
                  { label: "Other Operating Expenses (Rent, Salaries, Fuel)", val: -pnl.expenses.other_expenses, negative: true },
                  { label: "Total Operating Expenses", val: -pnl.expenses.total_expenses, bold: true, negative: true },
                  {
                    label: `Net Operating Profit (${pnl.net_margin_pct}% margin)`,
                    val: pnl.net_operating_profit,
                    highlight: true,
                  },
                ].map((row) => (
                  <div
                    key={row.label}
                    className={`py-3 flex items-center justify-between gap-4 ${
                      row.highlight
                        ? "bg-violet-50/60 dark:bg-violet-950/30 -mx-6 px-6 font-extrabold"
                        : row.bold
                        ? "font-bold"
                        : ""
                    }`}
                  >
                    <span className="text-slate-700 dark:text-slate-200">{row.label}</span>
                    <span
                      className={
                        row.highlight
                          ? row.val >= 0
                            ? "text-violet-700 dark:text-violet-300"
                            : "text-rose-600"
                          : row.negative
                          ? "text-rose-600"
                          : ""
                      }
                    >
                      {formatMoney(row.val, currency)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Export Center (CSV &amp; PDF)</CardTitle>
            <CardDescription>
              Download accountant-ready spreadsheets for the selected date range.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-2.5">
            {[
              { type: "profit_loss", label: "Profit & Loss Statement (CSV)" },
              { type: "sales", label: "Sales & Orders Report (CSV)" },
              { type: "expenses", label: "Business Expenses Ledger (CSV)" },
              { type: "inventory", label: "Inventory & Valuation (CSV)" },
              { type: "customers", label: "Customer CRM Directory (CSV)" },
            ].map((item) => (
              <Button
                key={item.type}
                variant="outline"
                className="w-full justify-between"
                disabled={downloading === `csv-${item.type}`}
                onClick={() => handleExport("csv", item.type)}
              >
                <span className="inline-flex items-center gap-2 text-xs font-semibold">
                  <FileSpreadsheet className="h-4 w-4 text-emerald-600" />
                  {item.label}
                </span>
                <Download className="h-3.5 w-3.5 text-slate-400" />
              </Button>
            ))}

            <div className="pt-2">
              <Button
                className="w-full"
                disabled={downloading === "pdf-profit_loss"}
                onClick={() => handleExport("pdf", "profit_loss")}
              >
                <FileText className="h-4 w-4" />
                Download Executive P&amp;L PDF
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
