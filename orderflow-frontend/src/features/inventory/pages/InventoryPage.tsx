import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  ArrowDownRight,
  ArrowUpRight,
  Boxes,
  History,
  PlusCircle,
  Search,
  TrendingUp,
} from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/app/AuthContext";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { extractApiError } from "@/lib/apiClient";
import { formatMoney } from "@/lib/utils";
import {
  adjustStockRequest,
  fetchInventorySummary,
  fetchLowStockProducts,
  fetchProducts,
  fetchStockMovements,
} from "@/features/products/api";
import {
  stockAdjustmentSchema,
  type StockAdjustmentFormValues,
} from "@/features/products/schemas";

export function InventoryPage() {
  const { activeBusiness, can } = useAuth();
  const canAdjust = can("inventory.adjust");
  const queryClient = useQueryClient();

  const [ledgerSearch, setLedgerSearch] = useState("");
  const [reasonFilter, setReasonFilter] = useState("");

  const summaryQuery = useQuery({
    queryKey: ["inventory-summary", activeBusiness?.id],
    queryFn: fetchInventorySummary,
  });

  const lowStockQuery = useQuery({
    queryKey: ["low-stock-products", activeBusiness?.id],
    queryFn: fetchLowStockProducts,
  });

  const productsQuery = useQuery({
    queryKey: ["products-for-inventory", activeBusiness?.id],
    queryFn: () => fetchProducts({}),
  });

  const movementsQuery = useQuery({
    queryKey: ["stock-movements", activeBusiness?.id, ledgerSearch, reasonFilter],
    queryFn: () =>
      fetchStockMovements({
        search: ledgerSearch || undefined,
        reason: reasonFilter || undefined,
      }),
  });

  const {
    register,
    handleSubmit,
    watch,
    setValue,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<StockAdjustmentFormValues>({
    resolver: zodResolver(stockAdjustmentSchema),
    defaultValues: {
      product: "",
      variation: "",
      mode: "ADD",
      amount: 10,
      reason: "RESTOCK",
      reference: "",
      note: "",
    },
  });

  const selectedProductId = watch("product");
  const selectedProduct = (productsQuery.data || []).find((p) => p.id === selectedProductId);

  const onAdjustSubmit = async (values: StockAdjustmentFormValues) => {
    try {
      const payload: {
        variation?: string;
        delta?: number;
        stock_quantity?: number;
        reason: string;
        reference?: string;
        note?: string;
      } = {
        reason: values.reason,
        reference: values.reference,
        note: values.note,
      };
      if (values.variation) {
        payload.variation = values.variation;
      }
      if (values.mode === "EXACT") {
        payload.stock_quantity = values.amount;
      } else if (values.mode === "SUBTRACT") {
        payload.delta = -Math.abs(values.amount);
      } else {
        payload.delta = Math.abs(values.amount);
      }

      await adjustStockRequest(values.product, payload);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["inventory-summary"] }),
        queryClient.invalidateQueries({ queryKey: ["low-stock-products"] }),
        queryClient.invalidateQueries({ queryKey: ["products"] }),
        queryClient.invalidateQueries({ queryKey: ["products-for-inventory"] }),
        queryClient.invalidateQueries({ queryKey: ["stock-movements"] }),
      ]);
      reset({
        product: values.product,
        variation: "",
        mode: "ADD",
        amount: 10,
        reason: "RESTOCK",
        reference: "",
        note: "",
      });
      toast.success("Inventory updated and recorded in stock ledger.");
    } catch (err) {
      toast.error(extractApiError(err, "Failed to adjust stock."));
    }
  };

  const currency = summaryQuery.data?.currency || activeBusiness?.currency || "NGN";
  const summary = summaryQuery.data;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight">Inventory &amp; Stock Ledger</h1>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          Monitor stock valuation, resolve low-stock alerts, record restocks/shrinkage, and audit
          every stock movement.
        </p>
      </div>

      {/* Valuation & Stock Health KPIs */}
      {summary && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <Card>
            <CardHeader className="pb-2">
              <CardDescription className="flex items-center justify-between">
                <span>Catalogue SKUs</span>
                <Boxes className="h-4 w-4 text-violet-600" />
              </CardDescription>
              <CardTitle className="text-2xl">{summary.active_skus}</CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-xs text-slate-500">{summary.total_skus} total non-archived</p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-2">
              <CardDescription>Stock Value (At Cost)</CardDescription>
              <CardTitle className="text-2xl">
                {formatMoney(summary.inventory_cost_value, currency)}
              </CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-xs text-slate-500">Capital tied in current stock</p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-2">
              <CardDescription className="flex items-center justify-between">
                <span>Retail Value</span>
                <TrendingUp className="h-4 w-4 text-emerald-600" />
              </CardDescription>
              <CardTitle className="text-2xl">
                {formatMoney(summary.inventory_retail_value, currency)}
              </CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-xs text-emerald-600 font-semibold">
                Est. Margin: {formatMoney(summary.projected_gross_profit, currency)}
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-2">
              <CardDescription className="flex items-center justify-between">
                <span>Stock Alerts</span>
                <AlertTriangle className="h-4 w-4 text-amber-500" />
              </CardDescription>
              <CardTitle className="text-2xl">
                {summary.low_stock_count + summary.out_of_stock_count}
              </CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-xs text-slate-500">
                {summary.low_stock_count} low • {summary.out_of_stock_count} out of stock
              </p>
            </CardContent>
          </Card>
        </div>
      )}

      {/* Low Stock Alerts + Quick Stock Adjustment */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Low Stock Queue */}
        <Card className="lg:col-span-5">
          <CardHeader>
            <div className="flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 text-amber-500" />
              <CardTitle className="text-base">Low &amp; Out-of-Stock Alerts</CardTitle>
            </div>
            <CardDescription>
              Active products at or below their configured reorder threshold.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {lowStockQuery.isLoading ? (
              <p className="text-xs text-slate-500">Checking stock thresholds...</p>
            ) : !lowStockQuery.data?.length ? (
              <p className="text-xs text-emerald-600 font-medium py-4">
                All active products are healthy and above reorder thresholds.
              </p>
            ) : (
              <div className="space-y-2.5 max-h-80 overflow-y-auto">
                {lowStockQuery.data.map((item) => (
                  <div
                    key={item.id}
                    className="flex items-center justify-between gap-2 p-3 rounded-xl border border-amber-200/70 dark:border-amber-900/50 bg-amber-50/50 dark:bg-amber-950/20"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-bold truncate">{item.name}</p>
                      <p className="text-[11px] text-slate-500">
                        {item.sku ? `${item.sku} • ` : ""}Threshold: {item.low_stock_threshold}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <Badge variant={item.stock_quantity <= 0 ? "danger" : "warning"}>
                        {item.stock_quantity} left
                      </Badge>
                      {canAdjust && (
                        <Button
                          type="button"
                          size="sm"
                          variant="secondary"
                          onClick={() => {
                            setValue("product", item.id, { shouldValidate: true });
                            setValue("mode", "ADD");
                            setValue("reason", "RESTOCK");
                          }}
                        >
                          Restock
                        </Button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Stock Adjustment Form */}
        <Card className="lg:col-span-7">
          <CardHeader>
            <div className="flex items-center gap-2">
              <PlusCircle className="h-4 w-4 text-violet-600" />
              <CardTitle className="text-base">Record Stock Restock or Adjustment</CardTitle>
            </div>
            <CardDescription>
              Every change writes an immutable audit entry in the stock movement ledger.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {!canAdjust ? (
              <p className="text-xs text-slate-500">
                Your role has read-only inventory access. Contact an Inventory Staff member,
                Manager, or Business Owner to adjust stock quantities.
              </p>
            ) : (
              <form onSubmit={handleSubmit(onAdjustSubmit)} className="space-y-4" noValidate>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <Label htmlFor="adj_prod">Product *</Label>
                    <select
                      id="adj_prod"
                      {...register("product")}
                      className="flex h-10 w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 px-3 text-sm"
                    >
                      <option value="">Select product...</option>
                      {(productsQuery.data || []).map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name} ({p.stock_quantity} in stock)
                        </option>
                      ))}
                    </select>
                    {errors.product && (
                      <p className="text-xs text-rose-600">{errors.product.message}</p>
                    )}
                  </div>

                  <div className="space-y-1">
                    <Label htmlFor="adj_var">Variation (Optional)</Label>
                    <select
                      id="adj_var"
                      {...register("variation")}
                      disabled={!selectedProduct?.variations?.length}
                      className="flex h-10 w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 px-3 text-sm disabled:opacity-50"
                    >
                      <option value="">Base Product Stock</option>
                      {(selectedProduct?.variations || []).map((v) => (
                        <option key={v.id} value={v.id}>
                          {v.name}: {v.option_value} ({v.stock_quantity} left)
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="space-y-1">
                    <Label htmlFor="adj_mode">Operation</Label>
                    <select
                      id="adj_mode"
                      {...register("mode")}
                      className="flex h-10 w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 px-3 text-sm"
                    >
                      <option value="ADD">Add Stock (+)</option>
                      <option value="SUBTRACT">Deduct Stock (-)</option>
                      <option value="EXACT">Set Exact Count (=)</option>
                    </select>
                  </div>

                  <div className="space-y-1">
                    <Label htmlFor="adj_amt">Quantity *</Label>
                    <Input id="adj_amt" type="number" min={0} {...register("amount")} />
                    {errors.amount && (
                      <p className="text-xs text-rose-600">{errors.amount.message}</p>
                    )}
                  </div>

                  <div className="space-y-1">
                    <Label htmlFor="adj_reason">Reason</Label>
                    <select
                      id="adj_reason"
                      {...register("reason")}
                      className="flex h-10 w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 px-3 text-sm"
                    >
                      <option value="RESTOCK">Restock / Supplier Purchase</option>
                      <option value="RETURN">Customer Return</option>
                      <option value="DAMAGE">Damaged / Expired</option>
                      <option value="ADJUSTMENT">Stocktake Audit Adjustment</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <Label htmlFor="adj_ref">Supplier Reference / Batch #</Label>
                    <Input
                      id="adj_ref"
                      placeholder="e.g. PO-2026-014"
                      {...register("reference")}
                    />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="adj_note">Note</Label>
                    <Input
                      id="adj_note"
                      placeholder="Restocked from Lagos warehouse"
                      {...register("note")}
                    />
                  </div>
                </div>

                <Button type="submit" disabled={isSubmitting}>
                  {isSubmitting ? "Recording..." : "Update Stock & Log Movement"}
                </Button>
              </form>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Immutable Stock Movement Ledger */}
      <Card className="overflow-hidden">
        <CardHeader className="border-b border-slate-100 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <History className="h-4 w-4 text-violet-600" />
              <CardTitle className="text-base">Stock Movement Ledger</CardTitle>
            </div>
            <CardDescription>
              Complete history of initial stock, restocks, sales, returns, and adjustments.
            </CardDescription>
          </div>

          <div className="flex flex-col sm:flex-row gap-2">
            <div className="relative">
              <Search className="h-3.5 w-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <Input
                value={ledgerSearch}
                onChange={(e) => setLedgerSearch(e.target.value)}
                placeholder="Search product, SKU, or ref..."
                className="pl-8 h-9 text-xs"
              />
            </div>
            <select
              value={reasonFilter}
              onChange={(e) => setReasonFilter(e.target.value)}
              className="h-9 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 px-3 text-xs"
            >
              <option value="">All Reasons</option>
              <option value="INITIAL">Initial Stock</option>
              <option value="RESTOCK">Restock</option>
              <option value="SALE">Order Sale</option>
              <option value="RETURN">Customer Return</option>
              <option value="DAMAGE">Damaged / Expired</option>
              <option value="ADJUSTMENT">Audit Adjustment</option>
            </select>
          </div>
        </CardHeader>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 dark:bg-slate-950 text-xs text-slate-500 uppercase">
              <tr>
                <th className="px-5 py-3 font-semibold">Date &amp; Time</th>
                <th className="px-5 py-3 font-semibold">Product</th>
                <th className="px-5 py-3 font-semibold">Reason</th>
                <th className="px-5 py-3 font-semibold">Change</th>
                <th className="px-5 py-3 font-semibold">Stock After</th>
                <th className="px-5 py-3 font-semibold">Reference / Actor</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {movementsQuery.isLoading ? (
                <tr>
                  <td colSpan={6} className="px-5 py-8 text-center text-xs text-slate-500">
                    Loading stock movements...
                  </td>
                </tr>
              ) : !movementsQuery.data?.length ? (
                <tr>
                  <td colSpan={6} className="px-5 py-8 text-center text-xs text-slate-500">
                    No stock movements recorded yet.
                  </td>
                </tr>
              ) : (
                movementsQuery.data.map((m) => {
                  const positive = m.delta >= 0;
                  return (
                    <tr key={m.id} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/40">
                      <td className="px-5 py-3 text-xs text-slate-500 whitespace-nowrap">
                        {new Date(m.created_at).toLocaleString()}
                      </td>
                      <td className="px-5 py-3">
                        <p className="font-semibold text-xs">{m.product_name}</p>
                        {m.variation_label && (
                          <p className="text-[11px] text-violet-600 dark:text-violet-400">
                            {m.variation_label}
                          </p>
                        )}
                      </td>
                      <td className="px-5 py-3">
                        <Badge
                          variant={
                            m.reason === "SALE"
                              ? "default"
                              : m.reason === "DAMAGE"
                              ? "danger"
                              : "success"
                          }
                        >
                          {m.reason}
                        </Badge>
                      </td>
                      <td className="px-5 py-3 font-bold text-xs">
                        <span
                          className={`inline-flex items-center gap-0.5 ${
                            positive ? "text-emerald-600" : "text-rose-600"
                          }`}
                        >
                          {positive ? (
                            <ArrowUpRight className="h-3.5 w-3.5" />
                          ) : (
                            <ArrowDownRight className="h-3.5 w-3.5" />
                          )}
                          {positive ? `+${m.delta}` : m.delta}
                        </span>
                      </td>
                      <td className="px-5 py-3 text-xs font-mono">
                        {m.previous_quantity} → <strong>{m.new_quantity}</strong>
                      </td>
                      <td className="px-5 py-3 text-xs text-slate-500">
                        <p className="truncate max-w-xs">
                          {m.reference ? `[${m.reference}] ` : ""}
                          {m.note || "—"}
                        </p>
                        <p className="text-[11px] text-slate-400">{m.actor_email || "Storefront"}</p>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
