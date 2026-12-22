import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { Plus, Receipt, Search, Trash2, Wallet, X } from "lucide-react";
import { useAuth } from "@/app/AuthContext";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { extractApiError } from "@/lib/apiClient";
import { formatMoney } from "@/lib/utils";
import type { ExpenseTypeCode } from "@/types/api";
import {
  createExpenseRequest,
  deleteExpenseRequest,
  fetchExpenseCategories,
  fetchExpenseSummary,
  fetchExpenses,
} from "../api";
import {
  EXPENSE_PAYMENT_METHODS,
  EXPENSE_TYPE_LABELS,
  EXPENSE_TYPE_OPTIONS,
  expenseFormSchema,
  type ExpenseFormValues,
} from "../schemas";

export function ExpensesPage() {
  const { activeBusiness, can } = useAuth();
  const queryClient = useQueryClient();
  const currency = activeBusiness?.currency || "NGN";
  const canManage = can("expenses.manage");

  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState<ExpenseTypeCode | "">("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [modalOpen, setModalOpen] = useState(false);

  const categoriesQuery = useQuery({
    queryKey: ["expense-categories", activeBusiness?.id],
    queryFn: fetchExpenseCategories,
    enabled: Boolean(activeBusiness),
  });

  const expensesQuery = useQuery({
    queryKey: ["expenses", activeBusiness?.id, search, typeFilter, dateFrom, dateTo],
    queryFn: () =>
      fetchExpenses({
        search: search.trim() || undefined,
        expense_type: typeFilter,
        date_from: dateFrom || undefined,
        date_to: dateTo || undefined,
      }),
    enabled: Boolean(activeBusiness),
  });

  const summaryQuery = useQuery({
    queryKey: ["expenses-summary", activeBusiness?.id, dateFrom, dateTo],
    queryFn: () =>
      fetchExpenseSummary({
        date_from: dateFrom || undefined,
        date_to: dateTo || undefined,
      }),
    enabled: Boolean(activeBusiness),
  });

  const form = useForm<ExpenseFormValues>({
    resolver: zodResolver(expenseFormSchema),
    defaultValues: {
      title: "",
      expense_type: "PACKAGING",
      category: "",
      amount: 0,
      expense_date: new Date().toISOString().slice(0, 10),
      vendor_name: "",
      payment_method: "BANK_TRANSFER",
      reference: "",
      notes: "",
    },
  });

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ["expenses"] });
    queryClient.invalidateQueries({ queryKey: ["expenses-summary"] });
    queryClient.invalidateQueries({ queryKey: ["dashboard-analytics"] });
    queryClient.invalidateQueries({ queryKey: ["profit-loss"] });
  };

  const createMutation = useMutation({
    mutationFn: createExpenseRequest,
    onSuccess: (created) => {
      toast.success(`Expense "${created.title}" recorded!`);
      invalidate();
      setModalOpen(false);
      form.reset({
        title: "",
        expense_type: "PACKAGING",
        category: "",
        amount: 0,
        expense_date: new Date().toISOString().slice(0, 10),
        vendor_name: "",
        payment_method: "BANK_TRANSFER",
        reference: "",
        notes: "",
      });
    },
    onError: (err) => toast.error(extractApiError(err, "Could not record expense.")),
  });

  const deleteMutation = useMutation({
    mutationFn: deleteExpenseRequest,
    onSuccess: () => {
      toast.success("Expense removed.");
      invalidate();
    },
    onError: (err) => toast.error(extractApiError(err, "Could not delete expense.")),
  });

  const expenses = expensesQuery.data || [];
  const summary = summaryQuery.data;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-slate-900 dark:text-white">
            Business Expense Tracking
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Log packaging, rider payouts, Instagram/Meta ads, gateway fees, and rent with duplicate
            protection for accurate net profit.
          </p>
        </div>

        {canManage && (
          <Button onClick={() => setModalOpen(true)}>
            <Plus className="h-4 w-4" />
            Record Expense
          </Button>
        )}
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Card>
          <CardContent className="p-5 flex items-center justify-between">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Total Expenses Logged
              </p>
              <p className="text-2xl font-extrabold mt-1 text-rose-600">
                {formatMoney(summary?.total_expenses || 0, currency)}
              </p>
              <p className="text-[11px] text-slate-400 mt-0.5">
                {summary?.count ?? 0} expense entries
              </p>
            </div>
            <div className="h-10 w-10 rounded-xl bg-rose-50 dark:bg-rose-950/60 text-rose-600 flex items-center justify-center">
              <Wallet className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>

        {(summary?.by_type || []).slice(0, 2).map((row) => (
          <Card key={row.expense_type}>
            <CardContent className="p-5 flex items-center justify-between">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                  {row.label}
                </p>
                <p className="text-xl font-extrabold mt-1">
                  {formatMoney(row.total, currency)}
                </p>
                <p className="text-[11px] text-slate-400 mt-0.5">Top expense category</p>
              </div>
              <div className="h-10 w-10 rounded-xl bg-violet-50 dark:bg-violet-950/60 text-violet-600 flex items-center justify-center">
                <Receipt className="h-5 w-5" />
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Filters */}
      <Card>
        <CardContent className="p-4 grid grid-cols-1 md:grid-cols-4 gap-3">
          <div className="relative">
            <Search className="h-4 w-4 text-slate-400 absolute left-3.5 top-3" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search title, vendor, ref..."
              className="pl-9"
            />
          </div>

          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value as ExpenseTypeCode | "")}
            className="h-10 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 px-3 text-sm"
          >
            <option value="">All Expense Types</option>
            {EXPENSE_TYPE_OPTIONS.map((t) => (
              <option key={t.value} value={t.value}>
                {t.label}
              </option>
            ))}
          </select>

          <Input
            type="date"
            value={dateFrom}
            onChange={(e) => setDateFrom(e.target.value)}
            placeholder="From date"
          />
          <Input
            type="date"
            value={dateTo}
            onChange={(e) => setDateTo(e.target.value)}
            placeholder="To date"
          />
        </CardContent>
      </Card>

      {/* Expenses Table */}
      <Card className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-slate-50 dark:bg-slate-950/60 text-xs uppercase text-slate-500 border-b border-slate-200/80 dark:border-slate-800">
              <tr>
                <th className="px-4 py-3.5 font-semibold">Date</th>
                <th className="px-4 py-3.5 font-semibold">Title &amp; Vendor</th>
                <th className="px-4 py-3.5 font-semibold">Type</th>
                <th className="px-4 py-3.5 font-semibold">Method / Ref</th>
                <th className="px-4 py-3.5 font-semibold">Amount</th>
                <th className="px-4 py-3.5 font-semibold text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800">
              {expensesQuery.isLoading ? (
                <tr>
                  <td colSpan={6} className="px-4 py-10 text-center text-slate-500">
                    Loading expenses...
                  </td>
                </tr>
              ) : expenses.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-12 text-center text-slate-500">
                    No expenses recorded yet. Click{" "}
                    <span className="font-semibold text-violet-600">Record Expense</span> to track
                    real operating costs and calculate your true net profit.
                  </td>
                </tr>
              ) : (
                expenses.map((exp) => (
                  <tr
                    key={exp.id}
                    className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition"
                  >
                    <td className="px-4 py-3.5 text-xs font-semibold text-slate-500">
                      {exp.expense_date}
                    </td>
                    <td className="px-4 py-3.5">
                      <p className="font-bold text-slate-900 dark:text-white">{exp.title}</p>
                      <p className="text-xs text-slate-400">
                        {exp.vendor_name || exp.category_name || "General vendor"}
                      </p>
                    </td>
                    <td className="px-4 py-3.5">
                      <Badge variant="default">
                        {EXPENSE_TYPE_LABELS[exp.expense_type] || exp.expense_type}
                      </Badge>
                    </td>
                    <td className="px-4 py-3.5 text-xs">
                      <p className="font-semibold">{exp.payment_method}</p>
                      {exp.reference && (
                        <p className="font-mono text-[11px] text-slate-400">{exp.reference}</p>
                      )}
                    </td>
                    <td className="px-4 py-3.5 font-extrabold text-rose-600">
                      -{formatMoney(exp.amount, exp.currency || currency)}
                    </td>
                    <td className="px-4 py-3.5 text-right">
                      {canManage && (
                        <Button
                          size="icon"
                          variant="ghost"
                          onClick={() => deleteMutation.mutate(exp.id)}
                        >
                          <Trash2 className="h-4 w-4 text-rose-500" />
                        </Button>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </Card>

      {/* Record Expense Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-lg w-full shadow-2xl">
            <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <h2 className="text-base font-extrabold">Record Business Expense</h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form
              onSubmit={form.handleSubmit((vals) => createMutation.mutate(vals))}
              className="p-6 space-y-4"
            >
              <div>
                <Label>Expense Title *</Label>
                <Input
                  {...form.register("title")}
                  placeholder="e.g. Branded Delivery Bags (200 pcs)"
                  className="mt-1"
                />
                {form.formState.errors.title && (
                  <p className="text-xs text-rose-600 mt-1">
                    {form.formState.errors.title.message}
                  </p>
                )}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <Label>Expense Type *</Label>
                  <select
                    {...form.register("expense_type")}
                    className="mt-1 h-10 w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 px-3 text-sm"
                  >
                    {EXPENSE_TYPE_OPTIONS.map((t) => (
                      <option key={t.value} value={t.value}>
                        {t.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <Label>Category</Label>
                  <select
                    {...form.register("category")}
                    className="mt-1 h-10 w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 px-3 text-sm"
                  >
                    <option value="">Optional category...</option>
                    {(categoriesQuery.data || []).map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <Label>Amount ({currency}) *</Label>
                  <Input
                    type="number"
                    step="0.01"
                    {...form.register("amount")}
                    className="mt-1"
                  />
                  {form.formState.errors.amount && (
                    <p className="text-xs text-rose-600 mt-1">
                      {form.formState.errors.amount.message}
                    </p>
                  )}
                </div>
                <div>
                  <Label>Date *</Label>
                  <Input type="date" {...form.register("expense_date")} className="mt-1" />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <Label>Vendor / Payee</Label>
                  <Input
                    {...form.register("vendor_name")}
                    placeholder="Supplier or rider name"
                    className="mt-1"
                  />
                </div>
                <div>
                  <Label>Payment Method</Label>
                  <select
                    {...form.register("payment_method")}
                    className="mt-1 h-10 w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 px-3 text-sm"
                  >
                    {EXPENSE_PAYMENT_METHODS.map((m) => (
                      <option key={m.value} value={m.value}>
                        {m.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <Label>Receipt / Transfer Reference (Prevents Duplicates)</Label>
                <Input
                  {...form.register("reference")}
                  placeholder="Optional reference code"
                  className="mt-1 font-mono text-xs"
                />
              </div>

              <div className="pt-2 flex justify-end gap-2">
                <Button type="button" variant="outline" onClick={() => setModalOpen(false)}>
                  Cancel
                </Button>
                <Button type="submit" disabled={createMutation.isPending}>
                  {createMutation.isPending ? "Saving..." : "Save Expense"}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
