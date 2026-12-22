import { useState } from "react";
import { Link } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { ArrowLeft, Pause, Play, Plus, Tag, Trash2, X } from "lucide-react";
import { useAuth } from "@/app/AuthContext";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { extractApiError } from "@/lib/apiClient";
import { formatMoney } from "@/lib/utils";
import {
  createPromoCodeRequest,
  deletePromoCodeRequest,
  fetchPromoCodes,
  togglePromoCodeRequest,
} from "../api";
import { promoCodeSchema, type PromoCodeFormValues } from "../schemas";

export function PromoCodesPage() {
  const { activeBusiness, can } = useAuth();
  const queryClient = useQueryClient();
  const currency = activeBusiness?.currency || "NGN";
  const canManage = can("orders.manage");
  const [modalOpen, setModalOpen] = useState(false);

  const promosQuery = useQuery({
    queryKey: ["promo-codes", activeBusiness?.id],
    queryFn: fetchPromoCodes,
    enabled: Boolean(activeBusiness),
  });

  const form = useForm<PromoCodeFormValues>({
    resolver: zodResolver(promoCodeSchema),
    defaultValues: {
      code: "",
      description: "",
      discount_type: "PERCENTAGE",
      discount_value: 10,
      min_order_amount: 0,
      max_uses: "",
      expires_at: "",
      is_active: true,
    },
  });

  const createMutation = useMutation({
    mutationFn: createPromoCodeRequest,
    onSuccess: (created) => {
      toast.success(`Promo code ${created.code} created!`);
      queryClient.invalidateQueries({ queryKey: ["promo-codes"] });
      setModalOpen(false);
      form.reset();
    },
    onError: (err) => toast.error(extractApiError(err, "Failed to create promo code.")),
  });

  const toggleMutation = useMutation({
    mutationFn: ({ id, is_active }: { id: string; is_active: boolean }) =>
      togglePromoCodeRequest(id, is_active),
    onSuccess: (updated) => {
      toast.success(
        updated.is_active ? `${updated.code} activated` : `${updated.code} paused`
      );
      queryClient.invalidateQueries({ queryKey: ["promo-codes"] });
    },
    onError: (err) => toast.error(extractApiError(err, "Could not update promo code.")),
  });

  const deleteMutation = useMutation({
    mutationFn: deletePromoCodeRequest,
    onSuccess: () => {
      toast.success("Promo code deleted.");
      queryClient.invalidateQueries({ queryKey: ["promo-codes"] });
    },
    onError: (err) => toast.error(extractApiError(err, "Could not delete promo code.")),
  });

  const promos = promosQuery.data || [];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <Link
            to="/dashboard/orders"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-violet-600 hover:underline mb-1"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Back to Orders
          </Link>
          <h1 className="text-2xl font-extrabold tracking-tight">Promo & Discount Codes</h1>
          <p className="text-sm text-slate-500">
            Create percentage or fixed Naira discount vouchers for storefront and manual orders.
          </p>
        </div>
        {canManage && (
          <Button onClick={() => setModalOpen(true)}>
            <Plus className="h-4 w-4" />
            New Promo Code
          </Button>
        )}
      </div>

      {promosQuery.isLoading ? (
        <Card>
          <CardContent className="p-10 text-center text-sm text-slate-500">
            Loading promo codes...
          </CardContent>
        </Card>
      ) : promos.length === 0 ? (
        <Card>
          <CardContent className="p-12 text-center space-y-3">
            <Tag className="h-9 w-9 text-violet-500 mx-auto" />
            <p className="font-bold">No promo codes yet</p>
            <p className="text-xs text-slate-500 max-w-md mx-auto">
              Reward repeat buyers or run flash sales on Instagram and WhatsApp with usage-capped
              discount codes.
            </p>
          </CardContent>
        </Card>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {promos.map((promo) => (
            <Card key={promo.id}>
              <CardContent className="p-5 space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <span className="inline-block font-mono font-extrabold text-sm px-2.5 py-1 rounded-lg bg-violet-50 dark:bg-violet-950/70 text-violet-700 dark:text-violet-300 border border-violet-200 dark:border-violet-800">
                      {promo.code}
                    </span>
                    <p className="text-xs text-slate-500 mt-1.5">
                      {promo.description || "Storefront & social order voucher"}
                    </p>
                  </div>
                  <Badge variant={promo.is_active ? "success" : "warning"}>
                    {promo.is_active ? "Active" : "Paused"}
                  </Badge>
                </div>

                <div className="pt-2 border-t border-slate-100 dark:border-slate-800 grid grid-cols-2 gap-2 text-xs">
                  <div>
                    <p className="text-slate-400">Discount</p>
                    <p className="font-extrabold text-sm">
                      {promo.discount_type === "PERCENTAGE"
                        ? `${Number(promo.discount_value)}% OFF`
                        : `${formatMoney(promo.discount_value, currency)} OFF`}
                    </p>
                  </div>
                  <div>
                    <p className="text-slate-400">Min Spend</p>
                    <p className="font-bold">
                      {Number(promo.min_order_amount) > 0
                        ? formatMoney(promo.min_order_amount, currency)
                        : "No minimum"}
                    </p>
                  </div>
                  <div>
                    <p className="text-slate-400">Redemptions</p>
                    <p className="font-bold">
                      {promo.uses_count} / {promo.max_uses ?? "∞"}
                    </p>
                  </div>
                  <div>
                    <p className="text-slate-400">Expires</p>
                    <p className="font-bold">
                      {promo.expires_at
                        ? new Date(promo.expires_at).toLocaleDateString()
                        : "Never"}
                    </p>
                  </div>
                </div>

                {canManage && (
                  <div className="pt-2 flex items-center justify-end gap-2">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() =>
                        toggleMutation.mutate({
                          id: promo.id,
                          is_active: !promo.is_active,
                        })
                      }
                    >
                      {promo.is_active ? (
                        <>
                          <Pause className="h-3.5 w-3.5" /> Pause
                        </>
                      ) : (
                        <>
                          <Play className="h-3.5 w-3.5" /> Activate
                        </>
                      )}
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => deleteMutation.mutate(promo.id)}
                    >
                      <Trash2 className="h-4 w-4 text-rose-500" />
                    </Button>
                  </div>
                )}
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-md w-full shadow-2xl">
            <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <h2 className="text-base font-extrabold">Create Promo Code</h2>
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
                <Label>Code *</Label>
                <Input
                  {...form.register("code")}
                  placeholder="e.g. PAYDAY15"
                  className="mt-1 uppercase font-mono"
                />
                {form.formState.errors.code && (
                  <p className="text-xs text-rose-600 mt-1">
                    {form.formState.errors.code.message}
                  </p>
                )}
              </div>

              <div>
                <Label>Description</Label>
                <Input
                  {...form.register("description")}
                  placeholder="Weekend flash sale discount"
                  className="mt-1"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <Label>Discount Type</Label>
                  <select
                    {...form.register("discount_type")}
                    className="mt-1 h-10 w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 px-3 text-sm"
                  >
                    <option value="PERCENTAGE">Percentage (%)</option>
                    <option value="FIXED">Fixed ({currency})</option>
                  </select>
                </div>
                <div>
                  <Label>Value *</Label>
                  <Input
                    type="number"
                    step="0.01"
                    {...form.register("discount_value")}
                    className="mt-1"
                  />
                  {form.formState.errors.discount_value && (
                    <p className="text-xs text-rose-600 mt-1">
                      {form.formState.errors.discount_value.message}
                    </p>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <Label>Min Order Spend ({currency})</Label>
                  <Input
                    type="number"
                    step="0.01"
                    {...form.register("min_order_amount")}
                    className="mt-1"
                  />
                </div>
                <div>
                  <Label>Max Redemptions</Label>
                  <Input
                    type="number"
                    min={1}
                    placeholder="Unlimited"
                    {...form.register("max_uses")}
                    className="mt-1"
                  />
                </div>
              </div>

              <div>
                <Label>Expiry Date (Optional)</Label>
                <Input type="date" {...form.register("expires_at")} className="mt-1" />
              </div>

              <div className="pt-2 flex justify-end gap-2">
                <Button type="button" variant="outline" onClick={() => setModalOpen(false)}>
                  Cancel
                </Button>
                <Button type="submit" disabled={createMutation.isPending}>
                  {createMutation.isPending ? "Saving..." : "Create Promo"}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
