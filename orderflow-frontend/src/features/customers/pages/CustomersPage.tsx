import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import {
  Award,
  Edit3,
  Eye,
  MapPin,
  MessageCircle,
  Phone,
  Plus,
  Printer,
  Repeat,
  Search,
  Send,
  Trash2,
  UserPlus,
  Users,
  Wallet,
  X,
} from "lucide-react";
import { useAuth } from "@/app/AuthContext";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { extractApiError } from "@/lib/apiClient";
import { formatMoney } from "@/lib/utils";
import { NIGERIAN_STATES } from "@/features/onboarding/constants";
import { ORDER_STATUS_META, PAYMENT_STATUS_META } from "@/features/orders/schemas";
import { openAuthenticatedOrderPdf } from "@/features/orders/api";
import type { CustomerItem, CustomerSegment } from "@/types/api";
import {
  addCustomerNoteRequest,
  createCustomerRequest,
  deleteCustomerNoteRequest,
  fetchCrmSummary,
  fetchCustomerDetail,
  fetchCustomerOrders,
  fetchCustomers,
  updateCustomerRequest,
} from "../api";
import {
  CUSTOMER_SEGMENT_META,
  customerFormSchema,
  type CustomerFormValues,
} from "../schemas";

function cleanDigits(phone: string): string {
  return (phone || "").replace(/\D/g, "");
}

export function CustomersPage() {
  const { activeBusiness, can } = useAuth();
  const queryClient = useQueryClient();
  const currency = activeBusiness?.currency || "NGN";
  const canManage = can("customers.manage");

  const [search, setSearch] = useState("");
  const [segmentFilter, setSegmentFilter] = useState<CustomerSegment | "">("");
  const [stateFilter, setStateFilter] = useState("");
  const [repeatOnly, setRepeatOnly] = useState(false);

  const [formOpen, setFormOpen] = useState(false);
  const [editingCustomer, setEditingCustomer] = useState<CustomerItem | null>(null);
  const [selectedCustomerId, setSelectedCustomerId] = useState<string | null>(null);
  const [noteInput, setNoteInput] = useState("");

  const summaryQuery = useQuery({
    queryKey: ["crm-summary", activeBusiness?.id],
    queryFn: fetchCrmSummary,
    enabled: Boolean(activeBusiness),
  });

  const customersQuery = useQuery({
    queryKey: ["customers", activeBusiness?.id, search, segmentFilter, stateFilter],
    queryFn: () =>
      fetchCustomers({
        search: search.trim() || undefined,
        segment: segmentFilter,
        state: stateFilter || undefined,
      }),
    enabled: Boolean(activeBusiness),
  });

  const selectedCustomerQuery = useQuery({
    queryKey: ["customer-detail", selectedCustomerId],
    queryFn: () => fetchCustomerDetail(selectedCustomerId!),
    enabled: Boolean(selectedCustomerId),
  });

  const customerOrdersQuery = useQuery({
    queryKey: ["customer-orders", selectedCustomerId],
    queryFn: () => fetchCustomerOrders(selectedCustomerId!),
    enabled: Boolean(selectedCustomerId) && can("orders.view"),
  });

  const form = useForm<CustomerFormValues>({
    resolver: zodResolver(customerFormSchema),
    defaultValues: {
      full_name: "",
      phone: "",
      whatsapp_number: "",
      email: "",
      instagram_handle: "",
      state: "",
      city: "",
      shipping_address: "",
      segment: "NEW",
      whatsapp_opt_in: true,
      marketing_opt_in: false,
      notes: "",
    },
  });

  const openCreateModal = () => {
    setEditingCustomer(null);
    form.reset({
      full_name: "",
      phone: "",
      whatsapp_number: "",
      email: "",
      instagram_handle: "",
      state: "",
      city: "",
      shipping_address: "",
      segment: "NEW",
      whatsapp_opt_in: true,
      marketing_opt_in: false,
      notes: "",
    });
    setFormOpen(true);
  };

  const openEditModal = (c: CustomerItem) => {
    setEditingCustomer(c);
    form.reset({
      full_name: c.full_name,
      phone: c.phone,
      whatsapp_number: c.whatsapp_number || "",
      email: c.email || "",
      instagram_handle: c.instagram_handle || "",
      state: c.state || "",
      city: c.city || "",
      shipping_address: c.shipping_address || "",
      segment: c.segment || "NEW",
      whatsapp_opt_in: c.whatsapp_opt_in,
      marketing_opt_in: c.marketing_opt_in,
      notes: c.notes || "",
    });
    setFormOpen(true);
  };

  const saveMutation = useMutation({
    mutationFn: (vals: CustomerFormValues) =>
      editingCustomer
        ? updateCustomerRequest(editingCustomer.id, vals)
        : createCustomerRequest(vals),
    onSuccess: (saved) => {
      toast.success(
        editingCustomer
          ? `${saved.full_name}'s profile updated!`
          : `${saved.full_name} added to CRM!`
      );
      queryClient.invalidateQueries({ queryKey: ["customers"] });
      queryClient.invalidateQueries({ queryKey: ["crm-summary"] });
      queryClient.invalidateQueries({ queryKey: ["customer-detail", saved.id] });
      setFormOpen(false);
      setEditingCustomer(null);
    },
    onError: (err) => toast.error(extractApiError(err, "Could not save customer.")),
  });

  const segmentMutation = useMutation({
    mutationFn: ({ id, segment }: { id: string; segment: CustomerSegment }) =>
      updateCustomerRequest(id, { segment }),
    onSuccess: (updated) => {
      toast.success(`Segment updated to ${CUSTOMER_SEGMENT_META[updated.segment].label}`);
      queryClient.invalidateQueries({ queryKey: ["customers"] });
      queryClient.invalidateQueries({ queryKey: ["crm-summary"] });
      queryClient.invalidateQueries({ queryKey: ["customer-detail", updated.id] });
    },
    onError: (err) => toast.error(extractApiError(err, "Failed to update segment.")),
  });

  const addNoteMutation = useMutation({
    mutationFn: ({ customerId, body }: { customerId: string; body: string }) =>
      addCustomerNoteRequest(customerId, body),
    onSuccess: (_, vars) => {
      toast.success("CRM note saved.");
      setNoteInput("");
      queryClient.invalidateQueries({ queryKey: ["customer-detail", vars.customerId] });
      queryClient.invalidateQueries({ queryKey: ["customers"] });
    },
    onError: (err) => toast.error(extractApiError(err, "Could not add note.")),
  });

  const deleteNoteMutation = useMutation({
    mutationFn: ({ customerId, noteId }: { customerId: string; noteId: string }) =>
      deleteCustomerNoteRequest(customerId, noteId),
    onSuccess: (_, vars) => {
      toast.success("Note removed.");
      queryClient.invalidateQueries({ queryKey: ["customer-detail", vars.customerId] });
      queryClient.invalidateQueries({ queryKey: ["customers"] });
    },
    onError: (err) => toast.error(extractApiError(err, "Could not remove note.")),
  });

  const displayedCustomers = useMemo(() => {
    const raw = customersQuery.data || [];
    if (!repeatOnly) return raw;
    return raw.filter((c) => c.is_repeat_customer);
  }, [customersQuery.data, repeatOnly]);

  const summary = summaryQuery.data;
  const activeCustomer = selectedCustomerQuery.data || null;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-slate-900 dark:text-white">
            Customer Relationship Management
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Segment buyers, identify repeat customers, track outstanding balances, and log follow-up notes.
          </p>
        </div>
        {canManage && (
          <Button onClick={openCreateModal}>
            <UserPlus className="h-4 w-4" />
            Add Customer
          </Button>
        )}
      </div>

      {/* CRM Summary KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card>
          <CardContent className="p-5 flex items-center justify-between">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Total Customers
              </p>
              <p className="text-2xl font-extrabold mt-1">
                {summary?.total_customers ?? 0}
              </p>
              <p className="text-[11px] text-slate-400 mt-0.5">
                {summary?.whatsapp_opted_in ?? 0} WhatsApp opted-in
              </p>
            </div>
            <div className="h-10 w-10 rounded-xl bg-violet-50 dark:bg-violet-950/60 text-violet-600 flex items-center justify-center">
              <Users className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-5 flex items-center justify-between">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Repeat Buyers
              </p>
              <p className="text-2xl font-extrabold mt-1 text-emerald-600">
                {summary?.repeat_customers ?? 0}
              </p>
              <p className="text-[11px] text-slate-400 mt-0.5">2+ confirmed orders</p>
            </div>
            <div className="h-10 w-10 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 flex items-center justify-center">
              <Repeat className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-5 flex items-center justify-between">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                VIP Customers
              </p>
              <p className="text-2xl font-extrabold mt-1 text-purple-700 dark:text-violet-300">
                {summary?.vip_customers ?? 0}
              </p>
              <p className="text-[11px] text-slate-400 mt-0.5">Priority segment</p>
            </div>
            <div className="h-10 w-10 rounded-xl bg-purple-50 dark:bg-purple-950/60 text-purple-600 flex items-center justify-center">
              <Award className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-5 flex items-center justify-between">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Customer Receivables
              </p>
              <p className="text-xl font-extrabold mt-1 text-rose-600">
                {formatMoney(summary?.total_outstanding_receivables || 0, currency)}
              </p>
              <p className="text-[11px] text-slate-400 mt-0.5">Unpaid order balances</p>
            </div>
            <div className="h-10 w-10 rounded-xl bg-rose-50 dark:bg-rose-950/60 text-rose-600 flex items-center justify-center">
              <Wallet className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Filters */}
      <Card>
        <CardContent className="p-4 grid grid-cols-1 md:grid-cols-4 gap-3 items-center">
          <div className="relative">
            <Search className="h-4 w-4 text-slate-400 absolute left-3.5 top-3" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search name, phone, @instagram, city..."
              className="pl-9"
            />
          </div>

          <select
            value={segmentFilter}
            onChange={(e) => setSegmentFilter(e.target.value as CustomerSegment | "")}
            className="h-10 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 px-3 text-sm"
          >
            <option value="">All CRM Segments</option>
            {Object.entries(CUSTOMER_SEGMENT_META).map(([key, meta]) => (
              <option key={key} value={key}>
                {meta.label}
              </option>
            ))}
          </select>

          <select
            value={stateFilter}
            onChange={(e) => setStateFilter(e.target.value)}
            className="h-10 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 px-3 text-sm"
          >
            <option value="">All Nigerian States</option>
            {NIGERIAN_STATES.map((st) => (
              <option key={st} value={st}>
                {st}
              </option>
            ))}
          </select>

          <label className="inline-flex items-center gap-2 text-xs font-semibold cursor-pointer select-none px-2">
            <input
              type="checkbox"
              checked={repeatOnly}
              onChange={(e) => setRepeatOnly(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300 text-violet-600 focus:ring-violet-500"
            />
            Repeat Buyers Only (2+ orders)
          </label>
        </CardContent>
      </Card>

      {/* Customer Directory Table */}
      <Card className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-slate-50 dark:bg-slate-950/60 text-xs uppercase text-slate-500 border-b border-slate-200/80 dark:border-slate-800">
              <tr>
                <th className="px-4 py-3.5 font-semibold">Customer</th>
                <th className="px-4 py-3.5 font-semibold">Contact</th>
                <th className="px-4 py-3.5 font-semibold">Location</th>
                <th className="px-4 py-3.5 font-semibold">Segment</th>
                <th className="px-4 py-3.5 font-semibold">Purchases</th>
                <th className="px-4 py-3.5 font-semibold">Balance Due</th>
                <th className="px-4 py-3.5 font-semibold text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800">
              {customersQuery.isLoading ? (
                <tr>
                  <td colSpan={7} className="px-4 py-10 text-center text-slate-500">
                    Loading customers...
                  </td>
                </tr>
              ) : displayedCustomers.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-12 text-center text-slate-500">
                    No customer profiles found. Customers are added automatically during orders or
                    via <span className="font-semibold text-violet-600">Add Customer</span>.
                  </td>
                </tr>
              ) : (
                displayedCustomers.map((c) => {
                  const segMeta = CUSTOMER_SEGMENT_META[c.segment] || CUSTOMER_SEGMENT_META.NEW;
                  return (
                    <tr
                      key={c.id}
                      className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition"
                    >
                      <td className="px-4 py-3.5">
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => setSelectedCustomerId(c.id)}
                            className="font-bold text-slate-900 dark:text-white hover:text-violet-600 cursor-pointer text-left"
                          >
                            {c.full_name}
                          </button>
                          {c.is_repeat_customer && (
                            <Badge variant="success">Repeat</Badge>
                          )}
                        </div>
                        <p className="text-[11px] text-slate-400">
                          {c.purchase_frequency_label}
                        </p>
                      </td>
                      <td className="px-4 py-3.5 text-xs">
                        <p className="font-semibold text-slate-700 dark:text-slate-200">
                          {c.phone}
                        </p>
                        {c.email && <p className="text-slate-400 truncate max-w-44">{c.email}</p>}
                        {c.instagram_handle && (
                          <p className="text-violet-600 font-medium">
                            @{c.instagram_handle.replace(/^@/, "")}
                          </p>
                        )}
                      </td>
                      <td className="px-4 py-3.5 text-xs text-slate-500">
                        {c.city || c.state ? `${c.city ? `${c.city}, ` : ""}${c.state}` : "—"}
                      </td>
                      <td className="px-4 py-3.5">
                        <Badge variant={segMeta.variant}>{segMeta.label}</Badge>
                      </td>
                      <td className="px-4 py-3.5">
                        <p className="font-bold">{formatMoney(c.total_spent, currency)}</p>
                        <p className="text-[11px] text-slate-400">
                          {c.total_orders} order{c.total_orders === 1 ? "" : "s"}
                        </p>
                      </td>
                      <td className="px-4 py-3.5">
                        {Number(c.outstanding_balance) > 0 ? (
                          <span className="font-bold text-rose-600">
                            {formatMoney(c.outstanding_balance, currency)}
                          </span>
                        ) : (
                          <span className="text-xs text-emerald-600 font-semibold">Cleared</span>
                        )}
                      </td>
                      <td className="px-4 py-3.5 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          {canManage && (
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={() => openEditModal(c)}
                            >
                              <Edit3 className="h-3.5 w-3.5" />
                            </Button>
                          )}
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => setSelectedCustomerId(c.id)}
                          >
                            <Eye className="h-3.5 w-3.5" />
                            360° Profile
                          </Button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </Card>

      {/* Create / Edit Customer Modal */}
      {formOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-xl w-full max-h-[92vh] overflow-y-auto shadow-2xl">
            <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <h2 className="text-base font-extrabold">
                {editingCustomer ? "Edit Customer Profile" : "Add Customer to CRM"}
              </h2>
              <button
                type="button"
                onClick={() => setFormOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form
              onSubmit={form.handleSubmit((vals) => saveMutation.mutate(vals))}
              className="p-6 space-y-4"
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <Label>Full Name *</Label>
                  <Input
                    {...form.register("full_name")}
                    placeholder="e.g. Zainab Ibrahim"
                    className="mt-1"
                  />
                  {form.formState.errors.full_name && (
                    <p className="text-xs text-rose-600 mt-1">
                      {form.formState.errors.full_name.message}
                    </p>
                  )}
                </div>
                <div>
                  <Label>Phone Number *</Label>
                  <Input
                    {...form.register("phone")}
                    placeholder="+2348033334444"
                    className="mt-1"
                  />
                  {form.formState.errors.phone && (
                    <p className="text-xs text-rose-600 mt-1">
                      {form.formState.errors.phone.message}
                    </p>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <Label>WhatsApp Number</Label>
                  <Input
                    {...form.register("whatsapp_number")}
                    placeholder="Defaults to phone"
                    className="mt-1"
                  />
                </div>
                <div>
                  <Label>Email Address</Label>
                  <Input
                    {...form.register("email")}
                    placeholder="buyer@email.com"
                    className="mt-1"
                  />
                  {form.formState.errors.email && (
                    <p className="text-xs text-rose-600 mt-1">
                      {form.formState.errors.email.message}
                    </p>
                  )}
                </div>
                <div>
                  <Label>Instagram Handle</Label>
                  <Input
                    {...form.register("instagram_handle")}
                    placeholder="@zainab_styles"
                    className="mt-1"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <Label>State</Label>
                  <select
                    {...form.register("state")}
                    className="mt-1 h-10 w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 px-3 text-sm"
                  >
                    <option value="">Select state...</option>
                    {NIGERIAN_STATES.map((st) => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <Label>City / Area</Label>
                  <Input
                    {...form.register("city")}
                    placeholder="e.g. Lekki / Wuse 2"
                    className="mt-1"
                  />
                </div>
                <div>
                  <Label>CRM Segment</Label>
                  <select
                    {...form.register("segment")}
                    className="mt-1 h-10 w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 px-3 text-sm"
                  >
                    {Object.entries(CUSTOMER_SEGMENT_META).map(([key, meta]) => (
                      <option key={key} value={key}>
                        {meta.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <Label>Default Delivery Address</Label>
                <Input
                  {...form.register("shipping_address")}
                  placeholder="House number, street, landmark..."
                  className="mt-1"
                />
              </div>

              <div>
                <Label>Profile Summary / Preferences</Label>
                <Input
                  {...form.register("notes")}
                  placeholder="e.g. Size 12 dresses, prefers morning delivery"
                  className="mt-1"
                />
              </div>

              <div className="flex flex-wrap gap-5 pt-1">
                <label className="inline-flex items-center gap-2 text-xs font-semibold cursor-pointer">
                  <input
                    type="checkbox"
                    {...form.register("whatsapp_opt_in")}
                    className="h-4 w-4 rounded border-slate-300 text-violet-600"
                  />
                  WhatsApp Updates Opt-In
                </label>
                <label className="inline-flex items-center gap-2 text-xs font-semibold cursor-pointer">
                  <input
                    type="checkbox"
                    {...form.register("marketing_opt_in")}
                    className="h-4 w-4 rounded border-slate-300 text-violet-600"
                  />
                  Promotional Follow-ups Opt-In
                </label>
              </div>

              <div className="pt-2 flex justify-end gap-2">
                <Button type="button" variant="outline" onClick={() => setFormOpen(false)}>
                  Cancel
                </Button>
                <Button type="submit" disabled={saveMutation.isPending}>
                  {saveMutation.isPending ? "Saving..." : "Save Customer"}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Customer 360° Drawer */}
      {selectedCustomerId && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex justify-end">
          <div className="bg-white dark:bg-slate-900 w-full max-w-2xl h-full overflow-y-auto shadow-2xl border-l border-slate-200 dark:border-slate-800 flex flex-col">
            <div className="sticky top-0 z-10 bg-white dark:bg-slate-900 px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="text-lg font-extrabold">
                    {activeCustomer?.full_name || "Loading..."}
                  </h2>
                  {activeCustomer?.is_repeat_customer && (
                    <Badge variant="success">Repeat Customer</Badge>
                  )}
                </div>
                {activeCustomer && (
                  <p className="text-xs text-slate-500">
                    {activeCustomer.phone}
                    {activeCustomer.email ? ` · ${activeCustomer.email}` : ""}
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={() => setSelectedCustomerId(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {!activeCustomer ? (
              <div className="p-8 text-center text-sm text-slate-500">
                Loading customer 360° profile...
              </div>
            ) : (
              <div className="p-6 space-y-6">
                {/* Quick Actions & Segment Switcher */}
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap gap-2">
                    {cleanDigits(activeCustomer.whatsapp_number || activeCustomer.phone) && (
                      <Button asChild size="sm" variant="secondary">
                        <a
                          href={`https://wa.me/${cleanDigits(
                            activeCustomer.whatsapp_number || activeCustomer.phone
                          )}`}
                          target="_blank"
                          rel="noreferrer"
                        >
                          <MessageCircle className="h-3.5 w-3.5" />
                          Chat on WhatsApp
                        </a>
                      </Button>
                    )}
                    <Button asChild size="sm" variant="outline">
                      <a href={`tel:${activeCustomer.phone}`}>
                        <Phone className="h-3.5 w-3.5" />
                        Call Buyer
                      </a>
                    </Button>
                    {canManage && (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => openEditModal(activeCustomer)}
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                        Edit Details
                      </Button>
                    )}
                  </div>

                  {canManage && (
                    <select
                      value={activeCustomer.segment}
                      onChange={(e) =>
                        segmentMutation.mutate({
                          id: activeCustomer.id,
                          segment: e.target.value as CustomerSegment,
                        })
                      }
                      className="h-9 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 px-3 text-xs font-bold"
                    >
                      {Object.entries(CUSTOMER_SEGMENT_META).map(([key, meta]) => (
                        <option key={key} value={key}>
                          Segment: {meta.label}
                        </option>
                      ))}
                    </select>
                  )}
                </div>

                {/* Lifetime Value Metrics */}
                <div className="grid grid-cols-3 gap-3">
                  <div className="rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-3.5">
                    <p className="text-[11px] font-semibold text-slate-500">Total Purchases</p>
                    <p className="text-base font-extrabold mt-0.5">
                      {formatMoney(activeCustomer.total_spent, currency)}
                    </p>
                  </div>
                  <div className="rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-3.5">
                    <p className="text-[11px] font-semibold text-slate-500">Orders Placed</p>
                    <p className="text-base font-extrabold mt-0.5">
                      {activeCustomer.total_orders}{" "}
                      <span className="text-xs font-medium text-slate-400">
                        ({activeCustomer.purchase_frequency_label})
                      </span>
                    </p>
                  </div>
                  <div className="rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-3.5">
                    <p className="text-[11px] font-semibold text-slate-500">Balance Due</p>
                    <p className="text-base font-extrabold mt-0.5 text-rose-600">
                      {formatMoney(activeCustomer.outstanding_balance, currency)}
                    </p>
                  </div>
                </div>

                {/* Delivery Address Card */}
                {(activeCustomer.shipping_address || activeCustomer.city || activeCustomer.state) && (
                  <div className="rounded-2xl border border-slate-200 dark:border-slate-800 p-4 flex items-start gap-2.5 text-xs">
                    <MapPin className="h-4 w-4 text-violet-600 shrink-0 mt-0.5" />
                    <div>
                      <p className="font-bold">Delivery Location</p>
                      <p className="text-slate-600 dark:text-slate-300 mt-0.5">
                        {activeCustomer.shipping_address || "No street address saved"}
                        {activeCustomer.city || activeCustomer.state
                          ? ` — ${[activeCustomer.city, activeCustomer.state]
                              .filter(Boolean)
                              .join(", ")}`
                          : ""}
                      </p>
                    </div>
                  </div>
                )}

                {/* Structured CRM Notes Thread */}
                <div className="rounded-2xl border border-slate-200 dark:border-slate-800 p-4 space-y-3">
                  <p className="text-xs font-bold uppercase tracking-wider text-slate-500">
                    CRM Notes & Follow-Up Log
                  </p>

                  {canManage && (
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        if (!noteInput.trim()) return;
                        addNoteMutation.mutate({
                          customerId: activeCustomer.id,
                          body: noteInput.trim(),
                        });
                      }}
                      className="flex gap-2"
                    >
                      <Input
                        value={noteInput}
                        onChange={(e) => setNoteInput(e.target.value)}
                        placeholder="Add measurement, delivery preference, or call note..."
                        className="h-9 text-xs"
                      />
                      <Button
                        type="submit"
                        size="sm"
                        disabled={addNoteMutation.isPending || !noteInput.trim()}
                      >
                        <Send className="h-3.5 w-3.5" />
                        Add
                      </Button>
                    </form>
                  )}

                  {activeCustomer.customer_notes.length === 0 ? (
                    <p className="text-xs text-slate-400">
                      No structured CRM notes recorded for this buyer yet.
                    </p>
                  ) : (
                    <div className="space-y-2">
                      {activeCustomer.customer_notes.map((n) => (
                        <div
                          key={n.id}
                          className="rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200/70 dark:border-slate-800 p-3 text-xs flex items-start justify-between gap-2"
                        >
                          <div>
                            <p className="text-slate-800 dark:text-slate-100">{n.body}</p>
                            <p className="text-[11px] text-slate-400 mt-1">
                              {n.author_name} · {new Date(n.created_at).toLocaleString()}
                            </p>
                          </div>
                          {canManage && (
                            <button
                              type="button"
                              onClick={() =>
                                deleteNoteMutation.mutate({
                                  customerId: activeCustomer.id,
                                  noteId: n.id,
                                })
                              }
                              className="p-1 text-slate-400 hover:text-rose-600 cursor-pointer"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Order History */}
                <div className="rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden">
                  <div className="px-4 py-3 bg-slate-50 dark:bg-slate-950 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
                    <p className="text-xs font-bold uppercase tracking-wider text-slate-500">
                      Order History
                    </p>
                    <Plus className="h-3.5 w-3.5 text-slate-400" />
                  </div>
                  {customerOrdersQuery.isLoading ? (
                    <div className="p-6 text-center text-xs text-slate-500">
                      Loading customer orders...
                    </div>
                  ) : (customerOrdersQuery.data || []).length === 0 ? (
                    <div className="p-6 text-center text-xs text-slate-400">
                      No orders placed by this customer yet.
                    </div>
                  ) : (
                    <div className="divide-y divide-slate-100 dark:divide-slate-800">
                      {(customerOrdersQuery.data || []).map((ord) => {
                        const stMeta = ORDER_STATUS_META[ord.status] || {
                          label: ord.status,
                          variant: "default" as const,
                        };
                        const payMeta = PAYMENT_STATUS_META[ord.payment_status] || {
                          label: ord.payment_status,
                          variant: "default" as const,
                        };
                        return (
                          <div
                            key={ord.id}
                            className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                          >
                            <div>
                              <div className="flex items-center gap-2">
                                <span className="font-extrabold text-sm">{ord.order_number}</span>
                                <Badge variant={stMeta.variant}>{stMeta.label}</Badge>
                                <Badge variant={payMeta.variant}>{payMeta.label}</Badge>
                              </div>
                              <p className="text-slate-500 mt-0.5">
                                {new Date(ord.created_at).toLocaleDateString()} · {ord.channel} ·{" "}
                                {ord.items.map((i) => `${i.quantity}x ${i.product_name}`).join(", ")}
                              </p>
                            </div>
                            <div className="flex items-center gap-2.5">
                              <div className="text-right">
                                <p className="font-extrabold text-sm">
                                  {formatMoney(ord.total_amount, ord.currency || currency)}
                                </p>
                                {Number(ord.balance_due) > 0 && (
                                  <p className="text-[11px] text-rose-600 font-semibold">
                                    Due: {formatMoney(ord.balance_due, ord.currency || currency)}
                                  </p>
                                )}
                              </div>
                              <Button
                                size="icon"
                                variant="outline"
                                title="Download Order Receipt PDF"
                                onClick={() =>
                                  openAuthenticatedOrderPdf(
                                    ord.id,
                                    "receipt",
                                    `receipt-${ord.order_number}.pdf`
                                  ).catch((err) =>
                                    toast.error(extractApiError(err, "Could not open receipt."))
                                  )
                                }
                              >
                                <Printer className="h-3.5 w-3.5" />
                              </Button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
