import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  MapPin,
  Navigation,
  Phone,
  Plus,
  Search,
  Trash2,
  Truck,
  UserCheck,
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
import { fetchOrders } from "@/features/orders/api";
import type { DeliveryItem, DeliveryProviderType, DeliveryStatusCode } from "@/types/api";
import {
  assignDeliveryRiderRequest,
  createDeliveryRequest,
  deleteDeliveryProofRequest,
  fetchDeliveries,
  fetchDeliveryRiders,
  fetchDeliverySummary,
  recordDeliveryFailureRequest,
  updateDeliveryStatusRequest,
  uploadDeliveryProofRequest,
} from "../api";
import {
  DELIVERY_PROVIDER_LABELS,
  DELIVERY_PROVIDER_OPTIONS,
  DELIVERY_STATUS_META,
  createDeliverySchema,
  type CreateDeliveryFormValues,
} from "../schemas";

export function DeliveriesPage() {
  const { activeBusiness, can } = useAuth();
  const queryClient = useQueryClient();
  const currency = activeBusiness?.currency || "NGN";
  const isDeliveryRiderOnly = activeBusiness?.role === "DELIVERY";
  const canAssign = can("deliveries.assign");
  const canUpdate = can("deliveries.update");

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<DeliveryStatusCode | "">("");
  const [providerFilter, setProviderFilter] = useState<DeliveryProviderType | "">("");

  const [createOpen, setCreateOpen] = useState(false);
  const [selectedDelivery, setSelectedDelivery] = useState<DeliveryItem | null>(null);
  const [assignDraft, setAssignDraft] = useState({
    assigned_rider: "",
    rider_name: "",
    rider_phone: "",
    rider_vehicle: "",
    provider_type: "INTERNAL_RIDER" as DeliveryProviderType,
    external_provider_ref: "",
    rider_payout_cost: "",
    estimated_delivery_date: "",
  });

  // Direct device proof-of-delivery upload state (NO URL inputs)
  const [proofFile, setProofFile] = useState<File | null>(null);
  const [proofPreviewUrl, setProofPreviewUrl] = useState("");
  const [receivedBy, setReceivedBy] = useState("");
  const [proofNote, setProofNote] = useState("");
  const [markDelivered, setMarkDelivered] = useState(true);

  // Failure modal state
  const [failingDelivery, setFailingDelivery] = useState<DeliveryItem | null>(null);
  const [failureReason, setFailureReason] = useState("");

  useEffect(() => {
    return () => {
      if (proofPreviewUrl) URL.revokeObjectURL(proofPreviewUrl);
    };
  }, [proofPreviewUrl]);

  const summaryQuery = useQuery({
    queryKey: ["delivery-summary", activeBusiness?.id],
    queryFn: fetchDeliverySummary,
    enabled: Boolean(activeBusiness),
  });

  const deliveriesQuery = useQuery({
    queryKey: ["deliveries", activeBusiness?.id, search, statusFilter, providerFilter],
    queryFn: () =>
      fetchDeliveries({
        search: search.trim() || undefined,
        status: statusFilter,
        provider_type: providerFilter,
      }),
    enabled: Boolean(activeBusiness),
  });

  const ridersQuery = useQuery({
    queryKey: ["delivery-riders", activeBusiness?.id],
    queryFn: fetchDeliveryRiders,
    enabled: Boolean(activeBusiness) && canAssign,
  });

  const ordersQuery = useQuery({
    queryKey: ["orders-for-deliveries", activeBusiness?.id],
    queryFn: () => fetchOrders(),
    enabled: Boolean(activeBusiness) && createOpen && canAssign,
  });

  const form = useForm<CreateDeliveryFormValues>({
    resolver: zodResolver(createDeliverySchema),
    defaultValues: {
      order: "",
      provider_type: "INTERNAL_RIDER",
      assigned_rider: "",
      rider_name: "",
      rider_phone: "",
      rider_vehicle: "",
      external_provider_ref: "",
      delivery_charge: 0,
      rider_payout_cost: 0,
      delivery_address: "",
      state: "",
      city: "",
      delivery_instructions: "",
      estimated_delivery_date: "",
    },
  });

  const invalidateAll = () => {
    queryClient.invalidateQueries({ queryKey: ["deliveries"] });
    queryClient.invalidateQueries({ queryKey: ["delivery-summary"] });
    queryClient.invalidateQueries({ queryKey: ["orders"] });
    queryClient.invalidateQueries({ queryKey: ["order-detail"] });
    queryClient.invalidateQueries({ queryKey: ["products"] });
  };

  const openManageDrawer = (dlv: DeliveryItem) => {
    setSelectedDelivery(dlv);
    setAssignDraft({
      assigned_rider: dlv.assigned_rider || "",
      rider_name: dlv.rider_name || "",
      rider_phone: dlv.rider_phone || "",
      rider_vehicle: dlv.rider_vehicle || "",
      provider_type: dlv.provider_type,
      external_provider_ref: dlv.external_provider_ref || "",
      rider_payout_cost: String(dlv.rider_payout_cost || "0"),
      estimated_delivery_date: dlv.estimated_delivery_date || "",
    });
    setReceivedBy(dlv.recipient_name || "");
    setProofNote("");
    setProofFile(null);
    if (proofPreviewUrl) URL.revokeObjectURL(proofPreviewUrl);
    setProofPreviewUrl("");
    setMarkDelivered(true);
  };

  const createMutation = useMutation({
    mutationFn: createDeliveryRequest,
    onSuccess: (created) => {
      toast.success(`Delivery ${created.delivery_number} created!`);
      invalidateAll();
      setCreateOpen(false);
      form.reset();
      openManageDrawer(created);
    },
    onError: (err) => toast.error(extractApiError(err, "Could not create delivery request.")),
  });

  const assignMutation = useMutation({
    mutationFn: (deliveryId: string) =>
      assignDeliveryRiderRequest(deliveryId, {
        assigned_rider: assignDraft.assigned_rider || null,
        rider_name: assignDraft.rider_name,
        rider_phone: assignDraft.rider_phone,
        rider_vehicle: assignDraft.rider_vehicle,
        provider_type: assignDraft.provider_type,
        external_provider_ref: assignDraft.external_provider_ref,
        rider_payout_cost: assignDraft.rider_payout_cost
          ? Number(assignDraft.rider_payout_cost)
          : undefined,
        estimated_delivery_date: assignDraft.estimated_delivery_date || null,
      }),
    onSuccess: (updated) => {
      toast.success("Dispatch rider & tracking updated!");
      setSelectedDelivery(updated);
      invalidateAll();
    },
    onError: (err) => toast.error(extractApiError(err, "Could not assign rider.")),
  });

  const statusMutation = useMutation({
    mutationFn: ({ id, status, note }: { id: string; status: DeliveryStatusCode; note?: string }) =>
      updateDeliveryStatusRequest(id, status, note),
    onSuccess: (updated) => {
      toast.success(`Delivery marked ${DELIVERY_STATUS_META[updated.status].label}`);
      if (selectedDelivery?.id === updated.id) setSelectedDelivery(updated);
      invalidateAll();
    },
    onError: (err) => toast.error(extractApiError(err, "Failed to update delivery status.")),
  });

  const failMutation = useMutation({
    mutationFn: ({ id, reason }: { id: string; reason: string }) =>
      recordDeliveryFailureRequest(id, reason),
    onSuccess: (updated) => {
      toast.warning(`Failed attempt #${updated.attempts_count} recorded.`);
      if (selectedDelivery?.id === updated.id) setSelectedDelivery(updated);
      setFailingDelivery(null);
      setFailureReason("");
      invalidateAll();
    },
    onError: (err) => toast.error(extractApiError(err, "Could not record failure.")),
  });

  const proofMutation = useMutation({
    mutationFn: async () => {
      if (!selectedDelivery || !proofFile) {
        throw new Error("Select a photo from your device camera or gallery.");
      }
      return uploadDeliveryProofRequest(
        selectedDelivery.id,
        proofFile,
        receivedBy.trim(),
        proofNote.trim(),
        markDelivered
      );
    },
    onSuccess: async () => {
      toast.success(
        markDelivered
          ? "Proof uploaded & delivery marked DELIVERED!"
          : "Proof of delivery photo attached!"
      );
      setProofFile(null);
      if (proofPreviewUrl) URL.revokeObjectURL(proofPreviewUrl);
      setProofPreviewUrl("");
      setProofNote("");
      invalidateAll();
      const refreshed = await fetchDeliveries({ search: selectedDelivery?.delivery_number });
      const found = refreshed.find((d) => d.id === selectedDelivery?.id);
      if (found) setSelectedDelivery(found);
    },
    onError: (err) => toast.error(extractApiError(err, "Proof upload failed.")),
  });

  const deleteProofMutation = useMutation({
    mutationFn: ({ deliveryId, proofId }: { deliveryId: string; proofId: string }) =>
      deleteDeliveryProofRequest(deliveryId, proofId),
    onSuccess: async (_, vars) => {
      toast.success("Proof photo removed.");
      invalidateAll();
      const refreshed = await fetchDeliveries({ search: selectedDelivery?.delivery_number });
      const found = refreshed.find((d) => d.id === vars.deliveryId);
      if (found) setSelectedDelivery(found);
    },
    onError: (err) => toast.error(extractApiError(err, "Could not remove proof.")),
  });

  const handleSelectProofFile = (file: File | undefined) => {
    if (!file) return;
    if (proofPreviewUrl) URL.revokeObjectURL(proofPreviewUrl);
    setProofFile(file);
    setProofPreviewUrl(URL.createObjectURL(file));
  };

  const deliveries = deliveriesQuery.data || [];
  const summary = summaryQuery.data;

  // Orders that don't have a delivery record yet
  const ordersWithoutDelivery = (ordersQuery.data || []).filter(
    (o) => !o.delivery_id && !["CANCELLED", "RETURNED", "REFUNDED"].includes(o.status)
  );

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-slate-900 dark:text-white">
            {isDeliveryRiderOnly ? "My Assigned Deliveries" : "Delivery & Dispatch Management"}
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            {isDeliveryRiderOnly
              ? "View assigned drop-offs, update live delivery status, and upload proof photos from your phone."
              : "Assign in-house riders or 3PL couriers (GIG, Kwik, Gokada, DHL) and track proof of delivery."}
          </p>
        </div>

        {canAssign && (
          <Button onClick={() => setCreateOpen(true)}>
            <Plus className="h-4 w-4" />
            New Delivery Request
          </Button>
        )}
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <Card>
          <CardContent className="p-4 sm:p-5 flex items-center justify-between">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                Pending Rider
              </p>
              <p className="text-2xl font-extrabold mt-1 text-amber-600">
                {summary?.pending_assignment ?? 0}
              </p>
            </div>
            <div className="h-10 w-10 rounded-xl bg-amber-50 dark:bg-amber-950/60 text-amber-600 flex items-center justify-center">
              <UserCheck className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-4 sm:p-5 flex items-center justify-between">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                Active / In Transit
              </p>
              <p className="text-2xl font-extrabold mt-1 text-violet-600">
                {summary?.active_in_transit ?? 0}
              </p>
            </div>
            <div className="h-10 w-10 rounded-xl bg-violet-50 dark:bg-violet-950/60 text-violet-600 flex items-center justify-center">
              <Truck className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-4 sm:p-5 flex items-center justify-between">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                Delivered
              </p>
              <p className="text-2xl font-extrabold mt-1 text-emerald-600">
                {summary?.delivered_count ?? 0}
              </p>
            </div>
            <div className="h-10 w-10 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 flex items-center justify-center">
              <CheckCircle2 className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-4 sm:p-5 flex items-center justify-between">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                Failed / Payouts
              </p>
              <p className="text-2xl font-extrabold mt-1 text-rose-600">
                {summary?.failed_count ?? 0}
              </p>
              {!isDeliveryRiderOnly && (
                <p className="text-[11px] text-slate-400 mt-0.5">
                  Rider cost: {formatMoney(summary?.total_rider_payout_costs || 0, currency)}
                </p>
              )}
            </div>
            <div className="h-10 w-10 rounded-xl bg-rose-50 dark:bg-rose-950/60 text-rose-600 flex items-center justify-center">
              <AlertTriangle className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Filters */}
      <Card>
        <CardContent className="p-4 grid grid-cols-1 md:grid-cols-3 gap-3">
          <div className="relative">
            <Search className="h-4 w-4 text-slate-400 absolute left-3.5 top-3" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search delivery #, order #, recipient, rider..."
              className="pl-9"
            />
          </div>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as DeliveryStatusCode | "")}
            className="h-10 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 px-3 text-sm"
          >
            <option value="">All Delivery Statuses</option>
            {Object.entries(DELIVERY_STATUS_META).map(([code, meta]) => (
              <option key={code} value={code}>
                {meta.label}
              </option>
            ))}
          </select>

          <select
            value={providerFilter}
            onChange={(e) => setProviderFilter(e.target.value as DeliveryProviderType | "")}
            className="h-10 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 px-3 text-sm"
          >
            <option value="">All Couriers / Providers</option>
            {DELIVERY_PROVIDER_OPTIONS.map((p) => (
              <option key={p.value} value={p.value}>
                {p.label}
              </option>
            ))}
          </select>
        </CardContent>
      </Card>

      {/* Mobile-First Delivery Cards Grid */}
      {deliveriesQuery.isLoading ? (
        <Card>
          <CardContent className="p-10 text-center text-sm text-slate-500">
            Loading deliveries...
          </CardContent>
        </Card>
      ) : deliveries.length === 0 ? (
        <Card>
          <CardContent className="p-12 text-center space-y-2">
            <Truck className="h-9 w-9 text-violet-500 mx-auto" />
            <p className="font-bold">No delivery requests found</p>
            <p className="text-xs text-slate-500">
              {isDeliveryRiderOnly
                ? "You currently have no deliveries assigned to your rider account."
                : "Create a delivery request from an order to assign a rider and capture proof of delivery."}
            </p>
          </CardContent>
        </Card>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {deliveries.map((dlv) => {
            const stMeta = DELIVERY_STATUS_META[dlv.status] || DELIVERY_STATUS_META.PENDING_ASSIGNMENT;
            return (
              <Card key={dlv.id} className="hover:border-violet-300 dark:hover:border-violet-800 transition">
                <CardContent className="p-5 space-y-3.5">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-mono font-extrabold text-xs text-violet-700 dark:text-violet-300">
                          {dlv.delivery_number}
                        </span>
                        <span className="text-xs text-slate-400">· {dlv.order_number}</span>
                      </div>
                      <h3 className="text-base font-extrabold mt-0.5">{dlv.recipient_name}</h3>
                    </div>
                    <Badge variant={stMeta.variant}>{stMeta.label}</Badge>
                  </div>

                  <div className="space-y-1.5 text-xs text-slate-600 dark:text-slate-300">
                    <p className="flex items-start gap-2">
                      <MapPin className="h-4 w-4 text-violet-600 shrink-0 mt-0.5" />
                      <span>
                        {dlv.delivery_address || "Store Pickup / No address"}
                        {dlv.city || dlv.state
                          ? ` (${[dlv.city, dlv.state].filter(Boolean).join(", ")})`
                          : ""}
                      </span>
                    </p>
                    <p className="flex items-center gap-2">
                      <Truck className="h-4 w-4 text-slate-400 shrink-0" />
                      <span>
                        {DELIVERY_PROVIDER_LABELS[dlv.provider_type] || dlv.provider_type}
                        {dlv.rider_name ? ` · Rider: ${dlv.rider_name}` : ""}
                        {dlv.external_provider_ref ? ` · Waybill: ${dlv.external_provider_ref}` : ""}
                      </span>
                    </p>
                    {dlv.failure_reason && dlv.status === "FAILED" && (
                      <p className="p-2 rounded-lg bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 font-medium">
                        Attempt #{dlv.attempts_count} Failed: {dlv.failure_reason}
                      </p>
                    )}
                  </div>

                  {/* Quick Mobile Actions */}
                  <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      {dlv.recipient_phone && (
                        <Button asChild size="sm" variant="outline">
                          <a href={`tel:${dlv.recipient_phone}`}>
                            <Phone className="h-3.5 w-3.5" />
                            Call
                          </a>
                        </Button>
                      )}
                      {canUpdate && dlv.status === "ASSIGNED" && (
                        <Button
                          size="sm"
                          variant="secondary"
                          onClick={() =>
                            statusMutation.mutate({ id: dlv.id, status: "PICKED_UP" })
                          }
                        >
                          Picked Up
                        </Button>
                      )}
                      {canUpdate && dlv.status === "PICKED_UP" && (
                        <Button
                          size="sm"
                          variant="secondary"
                          onClick={() =>
                            statusMutation.mutate({ id: dlv.id, status: "IN_TRANSIT" })
                          }
                        >
                          <Navigation className="h-3.5 w-3.5" />
                          Out for Delivery
                        </Button>
                      )}
                    </div>

                    <div className="flex items-center gap-1.5">
                      {dlv.proofs.length > 0 && (
                        <Badge variant="success">
                          <Camera className="h-3 w-3 mr-1" />
                          {dlv.proofs.length} Proof{dlv.proofs.length === 1 ? "" : "s"}
                        </Badge>
                      )}
                      <Button size="sm" onClick={() => openManageDrawer(dlv)}>
                        {isDeliveryRiderOnly ? "Update / Proof" : "Manage"}
                      </Button>
                    </div>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      {/* Create Delivery Request Modal */}
      {createOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-xl w-full max-h-[92vh] overflow-y-auto shadow-2xl">
            <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <h2 className="text-base font-extrabold">Create Delivery Request</h2>
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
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
                <Label>Order to Dispatch *</Label>
                <select
                  {...form.register("order")}
                  onChange={(e) => {
                    const ordId = e.target.value;
                    form.setValue("order", ordId);
                    const ord = ordersWithoutDelivery.find((o) => o.id === ordId);
                    if (ord) {
                      form.setValue("delivery_charge", Number(ord.delivery_fee || 0));
                      form.setValue("delivery_address", ord.delivery_address || "");
                    }
                  }}
                  className="mt-1 h-10 w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 px-3 text-sm"
                >
                  <option value="">Select order without delivery...</option>
                  {ordersWithoutDelivery.map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.order_number} — {o.customer_name} ({o.status})
                    </option>
                  ))}
                </select>
                {form.formState.errors.order && (
                  <p className="text-xs text-rose-600 mt-1">
                    {form.formState.errors.order.message}
                  </p>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <Label>Courier / Logistics Provider</Label>
                  <select
                    {...form.register("provider_type")}
                    className="mt-1 h-10 w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 px-3 text-sm"
                  >
                    {DELIVERY_PROVIDER_OPTIONS.map((p) => (
                      <option key={p.value} value={p.value}>
                        {p.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <Label>Assign In-House Rider</Label>
                  <select
                    {...form.register("assigned_rider")}
                    onChange={(e) => {
                      const uid = e.target.value;
                      form.setValue("assigned_rider", uid);
                      const r = (ridersQuery.data || []).find((x) => x.user_id === uid);
                      if (r) {
                        form.setValue("rider_name", r.name);
                        if (r.phone) form.setValue("rider_phone", r.phone);
                      }
                    }}
                    className="mt-1 h-10 w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 px-3 text-sm"
                  >
                    <option value="">Assign later / External rider</option>
                    {(ridersQuery.data || []).map((r) => (
                      <option key={r.user_id} value={r.user_id}>
                        {r.name} ({r.role})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <Label>Rider Name</Label>
                  <Input
                    {...form.register("rider_name")}
                    placeholder="Dispatch rider name"
                    className="mt-1"
                  />
                </div>
                <div>
                  <Label>Rider Phone</Label>
                  <Input
                    {...form.register("rider_phone")}
                    placeholder="+23480..."
                    className="mt-1"
                  />
                </div>
                <div>
                  <Label>Waybill / 3PL Ref</Label>
                  <Input
                    {...form.register("external_provider_ref")}
                    placeholder="GIG / DHL ref"
                    className="mt-1"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <Label>Customer Fee ({currency})</Label>
                  <Input
                    type="number"
                    step="0.01"
                    {...form.register("delivery_charge")}
                    className="mt-1"
                  />
                </div>
                <div>
                  <Label>Rider Payout Cost ({currency})</Label>
                  <Input
                    type="number"
                    step="0.01"
                    {...form.register("rider_payout_cost")}
                    className="mt-1"
                  />
                </div>
                <div>
                  <Label>Est. Delivery Date</Label>
                  <Input type="date" {...form.register("estimated_delivery_date")} className="mt-1" />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <Label>State</Label>
                  <select
                    {...form.register("state")}
                    className="mt-1 h-10 w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 px-3 text-sm"
                  >
                    <option value="">Auto from customer...</option>
                    {NIGERIAN_STATES.map((st) => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <Label>City / Area</Label>
                  <Input {...form.register("city")} placeholder="e.g. Ikeja / Wuse 2" className="mt-1" />
                </div>
              </div>

              <div>
                <Label>Delivery Address</Label>
                <Input
                  {...form.register("delivery_address")}
                  placeholder="Street address & landmark"
                  className="mt-1"
                />
              </div>

              <div className="pt-2 flex justify-end gap-2">
                <Button type="button" variant="outline" onClick={() => setCreateOpen(false)}>
                  Cancel
                </Button>
                <Button type="submit" disabled={createMutation.isPending}>
                  {createMutation.isPending ? "Creating..." : "Create Dispatch"}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Manage Delivery & Proof-of-Delivery Drawer */}
      {selectedDelivery && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex justify-end">
          <div className="bg-white dark:bg-slate-900 w-full max-w-2xl h-full overflow-y-auto shadow-2xl border-l border-slate-200 dark:border-slate-800 flex flex-col">
            <div className="sticky top-0 z-10 bg-white dark:bg-slate-900 px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="text-lg font-extrabold font-mono">
                    {selectedDelivery.delivery_number}
                  </h2>
                  <Badge variant={DELIVERY_STATUS_META[selectedDelivery.status].variant}>
                    {DELIVERY_STATUS_META[selectedDelivery.status].label}
                  </Badge>
                </div>
                <p className="text-xs text-slate-500">
                  Order {selectedDelivery.order_number} · {selectedDelivery.recipient_name} (
                  {selectedDelivery.recipient_phone})
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedDelivery(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="p-6 space-y-6">
              {/* Status Action Bar */}
              {canUpdate && (
                <div className="rounded-2xl border border-slate-200 dark:border-slate-800 p-4 space-y-3">
                  <p className="text-xs font-bold uppercase tracking-wider text-slate-500">
                    Live Dispatch Status
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {(
                      ["ASSIGNED", "PICKED_UP", "IN_TRANSIT", "DELIVERED", "RETURNED"] as DeliveryStatusCode[]
                    ).map((st) => (
                      <Button
                        key={st}
                        size="sm"
                        variant={selectedDelivery.status === st ? "default" : "outline"}
                        disabled={statusMutation.isPending || selectedDelivery.status === st}
                        onClick={() =>
                          statusMutation.mutate({ id: selectedDelivery.id, status: st })
                        }
                      >
                        {DELIVERY_STATUS_META[st].label}
                      </Button>
                    ))}
                    <Button
                      size="sm"
                      variant="destructive"
                      onClick={() => {
                        setFailingDelivery(selectedDelivery);
                        setFailureReason("");
                      }}
                    >
                      <AlertTriangle className="h-3.5 w-3.5" />
                      Record Failed Attempt
                    </Button>
                  </div>
                </div>
              )}

              {/* Direct Device Proof-of-Delivery Photo Upload (NO URL input) */}
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 p-4 space-y-3">
                <div className="flex items-center gap-2">
                  <Camera className="h-4 w-4 text-violet-600" />
                  <p className="text-xs font-bold uppercase tracking-wider text-slate-500">
                    Proof of Delivery Photos
                  </p>
                </div>

                {canUpdate && (
                  <div className="rounded-xl bg-violet-50/60 dark:bg-violet-950/20 border border-dashed border-violet-300 dark:border-violet-800 p-4 space-y-3">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <Label>Received By (Name)</Label>
                        <Input
                          value={receivedBy}
                          onChange={(e) => setReceivedBy(e.target.value)}
                          placeholder="Recipient / security guard name"
                          className="mt-1 bg-white dark:bg-slate-950"
                        />
                      </div>
                      <div>
                        <Label>Delivery Note (Optional)</Label>
                        <Input
                          value={proofNote}
                          onChange={(e) => setProofNote(e.target.value)}
                          placeholder="e.g. Left at front desk"
                          className="mt-1 bg-white dark:bg-slate-950"
                        />
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <label className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-white dark:bg-slate-900 border border-violet-300 dark:border-violet-700 text-xs font-bold text-violet-700 dark:text-violet-300 cursor-pointer hover:bg-violet-50">
                        <Camera className="h-4 w-4" />
                        {proofFile ? proofFile.name : "Take / Upload Photo"}
                        <input
                          type="file"
                          accept="image/jpeg,image/png,image/webp"
                          capture="environment"
                          className="hidden"
                          onChange={(e) => handleSelectProofFile(e.target.files?.[0])}
                        />
                      </label>

                      <label className="inline-flex items-center gap-2 text-xs font-semibold cursor-pointer">
                        <input
                          type="checkbox"
                          checked={markDelivered}
                          onChange={(e) => setMarkDelivered(e.target.checked)}
                          className="h-4 w-4 rounded border-slate-300 text-violet-600"
                        />
                        Auto-mark DELIVERED
                      </label>
                    </div>

                    {proofPreviewUrl && (
                      <div className="flex items-center gap-3 pt-1">
                        <img
                          src={proofPreviewUrl}
                          alt="Proof preview"
                          className="h-20 w-20 rounded-xl object-cover border border-slate-200 dark:border-slate-700"
                        />
                        <Button
                          type="button"
                          disabled={proofMutation.isPending}
                          onClick={() => proofMutation.mutate()}
                        >
                          {proofMutation.isPending ? "Uploading..." : "Upload Proof Photo"}
                        </Button>
                      </div>
                    )}
                  </div>
                )}

                {selectedDelivery.proofs.length === 0 ? (
                  <p className="text-xs text-slate-400">
                    No proof-of-delivery photos uploaded yet.
                  </p>
                ) : (
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                    {selectedDelivery.proofs.map((proof) => (
                      <div
                        key={proof.id}
                        className="rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden bg-slate-50 dark:bg-slate-950"
                      >
                        <a href={proof.url} target="_blank" rel="noreferrer">
                          <img
                            src={proof.url}
                            alt="Proof of delivery"
                            className="h-28 w-full object-cover"
                          />
                        </a>
                        <div className="p-2 text-[11px] flex items-start justify-between gap-1">
                          <div className="min-w-0">
                            <p className="font-bold truncate">
                              {proof.recipient_received_by || "Received"}
                            </p>
                            <p className="text-slate-400 truncate">
                              {new Date(proof.created_at).toLocaleDateString()}
                            </p>
                          </div>
                          {canUpdate && (
                            <button
                              type="button"
                              onClick={() =>
                                deleteProofMutation.mutate({
                                  deliveryId: selectedDelivery.id,
                                  proofId: proof.id,
                                })
                              }
                              className="text-slate-400 hover:text-rose-600 cursor-pointer"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Rider Assignment Panel (Owner / Manager only) */}
              {canAssign && (
                <div className="rounded-2xl border border-slate-200 dark:border-slate-800 p-4 space-y-3">
                  <p className="text-xs font-bold uppercase tracking-wider text-slate-500">
                    Rider &amp; Courier Assignment
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <Label>Logistics Provider</Label>
                      <select
                        value={assignDraft.provider_type}
                        onChange={(e) =>
                          setAssignDraft((d) => ({
                            ...d,
                            provider_type: e.target.value as DeliveryProviderType,
                          }))
                        }
                        className="mt-1 h-9 w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 px-3 text-xs"
                      >
                        {DELIVERY_PROVIDER_OPTIONS.map((p) => (
                          <option key={p.value} value={p.value}>
                            {p.label}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <Label>Assigned Workspace Rider</Label>
                      <select
                        value={assignDraft.assigned_rider}
                        onChange={(e) => {
                          const uid = e.target.value;
                          const r = (ridersQuery.data || []).find((x) => x.user_id === uid);
                          setAssignDraft((d) => ({
                            ...d,
                            assigned_rider: uid,
                            rider_name: r ? r.name : d.rider_name,
                            rider_phone: r && r.phone ? r.phone : d.rider_phone,
                          }));
                        }}
                        className="mt-1 h-9 w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 px-3 text-xs"
                      >
                        <option value="">Unassigned / External Rider</option>
                        {(ridersQuery.data || []).map((r) => (
                          <option key={r.user_id} value={r.user_id}>
                            {r.name} ({r.role})
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <Label>Rider Name</Label>
                      <Input
                        value={assignDraft.rider_name}
                        onChange={(e) =>
                          setAssignDraft((d) => ({ ...d, rider_name: e.target.value }))
                        }
                        className="mt-1 h-9 text-xs"
                      />
                    </div>
                    <div>
                      <Label>Rider Phone</Label>
                      <Input
                        value={assignDraft.rider_phone}
                        onChange={(e) =>
                          setAssignDraft((d) => ({ ...d, rider_phone: e.target.value }))
                        }
                        className="mt-1 h-9 text-xs"
                      />
                    </div>
                    <div>
                      <Label>Waybill / 3PL Ref</Label>
                      <Input
                        value={assignDraft.external_provider_ref}
                        onChange={(e) =>
                          setAssignDraft((d) => ({
                            ...d,
                            external_provider_ref: e.target.value,
                          }))
                        }
                        className="mt-1 h-9 text-xs"
                      />
                    </div>
                    <div>
                      <Label>Rider Payout Cost ({currency})</Label>
                      <Input
                        type="number"
                        step="0.01"
                        value={assignDraft.rider_payout_cost}
                        onChange={(e) =>
                          setAssignDraft((d) => ({
                            ...d,
                            rider_payout_cost: e.target.value,
                          }))
                        }
                        className="mt-1 h-9 text-xs"
                      />
                    </div>
                  </div>
                  <div className="flex justify-end">
                    <Button
                      size="sm"
                      disabled={assignMutation.isPending}
                      onClick={() => assignMutation.mutate(selectedDelivery.id)}
                    >
                      {assignMutation.isPending ? "Saving..." : "Save Assignment"}
                    </Button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Record Failed Delivery Modal */}
      {failingDelivery && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-md w-full shadow-2xl p-6 space-y-4">
            <div className="flex items-center gap-2 text-rose-600 font-extrabold text-base">
              <AlertTriangle className="h-5 w-5" />
              Record Failed Delivery Attempt
            </div>
            <p className="text-xs text-slate-500">
              Logging a failed attempt for <strong>{failingDelivery.delivery_number}</strong>{" "}
              increments the attempt counter and puts order{" "}
              <strong>{failingDelivery.order_number}</strong> on hold for follow-up.
            </p>
            <div>
              <Label>Failure Reason *</Label>
              <Input
                value={failureReason}
                onChange={(e) => setFailureReason(e.target.value)}
                placeholder="e.g. Recipient phone switched off / Wrong address"
                className="mt-1"
              />
            </div>
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setFailingDelivery(null)}>
                Cancel
              </Button>
              <Button
                variant="destructive"
                disabled={failMutation.isPending || failureReason.trim().length < 3}
                onClick={() =>
                  failMutation.mutate({
                    id: failingDelivery.id,
                    reason: failureReason.trim(),
                  })
                }
              >
                Save Failed Attempt
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
