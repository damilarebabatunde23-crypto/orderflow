import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, CheckCircle2, Copy, ImagePlus, Save } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/app/AuthContext";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { extractApiError } from "@/lib/apiClient";
import {
  checkSlugAvailability,
  fetchCurrentBusiness,
  updateBusinessProfileRequest,
} from "@/features/onboarding/api";
import {
  BUSINESS_CATEGORIES,
  NIGERIAN_STATES,
  SUPPORTED_CURRENCIES,
  SUPPORTED_TIMEZONES,
} from "@/features/onboarding/constants";
import {
  workspaceProfileSchema,
  type WorkspaceProfileFormValues,
} from "@/features/onboarding/schemas";

export function BusinessSettingsPage() {
  const { refreshUser } = useAuth();
  const queryClient = useQueryClient();
  const [logoFile, setLogoFile] = useState<File | null>(null);
  const [logoPreview, setLogoPreview] = useState<string>("");
  const [copied, setCopied] = useState(false);

  const { data: business, isLoading } = useQuery({
    queryKey: ["current-business"],
    queryFn: fetchCurrentBusiness,
  });

  const {
    register,
    handleSubmit,
    watch,
    setValue,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<WorkspaceProfileFormValues>({
    resolver: zodResolver(workspaceProfileSchema),
  });

  useEffect(() => {
    if (business) {
      const prefs = business.delivery_preferences || {};
      const socials = business.social_links || {};
      reset({
        name: business.name || "",
        slug: business.slug || "",
        category: business.category || "Fashion & Apparel",
        description: business.description || "",
        phone: business.phone || "",
        email: business.email || "",
        address: business.address || "",
        state: business.state || "Lagos",
        city: business.city || "",
        currency: business.currency || "NGN",
        timezone: business.timezone || "Africa/Lagos",
        tax_rate: Number(business.tax_rate || 0),
        whatsapp_number: business.whatsapp_number || "",
        instagram_handle: business.instagram_handle || "",
        tiktok: socials.tiktok || "",
        facebook: socials.facebook || "",
        twitter: socials.twitter || "",
        website: socials.website || "",
        offers_pickup: prefs.offers_pickup ?? true,
        pickup_address: prefs.pickup_address || "",
        offers_nationwide_delivery: prefs.offers_nationwide_delivery ?? true,
        default_within_city_fee: prefs.default_within_city_fee ?? 2500,
        default_interstate_fee: prefs.default_interstate_fee ?? 5000,
        free_delivery_threshold: prefs.free_delivery_threshold ?? 0,
        estimated_delivery_window: prefs.estimated_delivery_window || "1-3 business days",
      });
      if (business.resolved_logo_url) {
        setLogoPreview(business.resolved_logo_url);
      }
    }
  }, [business, reset]);

  const watchedSlug = watch("slug");
  const slugQuery = useQuery({
    queryKey: ["settings-slug-check", watchedSlug],
    queryFn: () => checkSlugAvailability(watchedSlug),
    enabled: Boolean(watchedSlug && watchedSlug.length >= 2),
  });

  const onSubmit = async (values: WorkspaceProfileFormValues) => {
    try {
      await updateBusinessProfileRequest(values, logoFile);
      setLogoFile(null);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["current-business"] }),
        refreshUser(),
      ]);
      toast.success("Business details updated successfully.");
    } catch (err) {
      toast.error(extractApiError(err, "Failed to update business settings."));
    }
  };

  if (isLoading || !business) {
    return <p className="text-sm text-slate-500">Loading workspace settings...</p>;
  }

  const publicUrl = `${window.location.origin}/store/${business.slug}`;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight">Business Profile &amp; Settings</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Update your storefront slug, logo, Nigerian state/city, social handles, and delivery
            preferences.
          </p>
        </div>

        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => {
            navigator.clipboard.writeText(publicUrl);
            setCopied(true);
            setTimeout(() => setCopied(false), 1800);
          }}
        >
          {copied ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
          {copied ? "Copied Store Link" : `orderflow.ng/store/${business.slug}`}
        </Button>
      </div>

      <form onSubmit={handleSubmit(onSubmit)} className="space-y-6" noValidate>
        {/* Brand & Storefront Slug */}
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Brand Identity &amp; Storefront Slug</CardTitle>
            <CardDescription>
              Displayed on your public online shop, customer order tracking, and PDF receipts.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="space-y-1.5">
                <Label htmlFor="name">Business Name *</Label>
                <Input id="name" {...register("name")} />
                {errors.name && <p className="text-xs text-rose-600">{errors.name.message}</p>}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="category">Category *</Label>
                <select
                  id="category"
                  {...register("category")}
                  className="flex h-10 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-800 dark:bg-slate-950"
                >
                  {BUSINESS_CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="slug">Storefront Slug *</Label>
                <Input id="slug" className="font-mono" {...register("slug")} />
                {errors.slug && <p className="text-xs text-rose-600">{errors.slug.message}</p>}
                {slugQuery.data && (
                  <p className="text-[11px]">
                    {slugQuery.data.available ? (
                      <span className="inline-flex items-center gap-1 text-emerald-600 font-semibold">
                        <CheckCircle2 className="h-3 w-3" /> /store/{slugQuery.data.slug} available
                      </span>
                    ) : (
                      <span className="text-amber-600">
                        Taken —{" "}
                        <button
                          type="button"
                          onClick={() =>
                            setValue("slug", slugQuery.data.suggestion, { shouldValidate: true })
                          }
                          className="underline font-bold cursor-pointer"
                        >
                          use {slugQuery.data.suggestion}
                        </button>
                      </span>
                    )}
                  </p>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-start">
              <div className="md:col-span-2 space-y-1.5">
                <Label htmlFor="description">Store Description</Label>
                <textarea
                  id="description"
                  rows={3}
                  {...register("description")}
                  className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm dark:border-slate-800 dark:bg-slate-950 focus:border-violet-600 focus:outline-none"
                />
              </div>

              <div className="space-y-1.5">
                <Label>Business Logo</Label>
                <div className="flex items-center gap-3">
                  {logoPreview && (
                    <img
                      src={logoPreview}
                      alt="Store logo"
                      className="h-14 w-14 rounded-xl object-cover border border-slate-200 dark:border-slate-800 shrink-0"
                    />
                  )}
                  <label className="flex-1 inline-flex items-center justify-center gap-2 px-3 py-3 rounded-xl border border-dashed border-violet-300 dark:border-violet-800 bg-violet-50/40 dark:bg-violet-950/20 text-xs font-semibold text-violet-800 dark:text-violet-300 cursor-pointer hover:border-violet-500 transition">
                    <ImagePlus className="h-4 w-4 shrink-0" />
                    <span className="truncate">{logoFile ? logoFile.name : "Upload Logo"}</span>
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) {
                          setLogoFile(f);
                          setLogoPreview(URL.createObjectURL(f));
                        }
                      }}
                    />
                  </label>
                </div>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Contact, Location & Accounting */}
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Contact, Location &amp; Accounting</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="space-y-1.5">
                <Label htmlFor="phone">Phone *</Label>
                <Input id="phone" {...register("phone")} />
                {errors.phone && <p className="text-xs text-rose-600">{errors.phone.message}</p>}
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="email">Business Email *</Label>
                <Input id="email" type="email" {...register("email")} />
                {errors.email && <p className="text-xs text-rose-600">{errors.email.message}</p>}
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="address">Street Address *</Label>
                <Input id="address" {...register("address")} />
                {errors.address && (
                  <p className="text-xs text-rose-600">{errors.address.message}</p>
                )}
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="state">State *</Label>
                <select
                  id="state"
                  {...register("state")}
                  className="flex h-10 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-800 dark:bg-slate-950"
                >
                  {NIGERIAN_STATES.map((st) => (
                    <option key={st} value={st}>
                      {st}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="city">City / Area *</Label>
                <Input id="city" {...register("city")} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="currency">Currency</Label>
                <select
                  id="currency"
                  {...register("currency")}
                  className="flex h-10 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-800 dark:bg-slate-950"
                >
                  {SUPPORTED_CURRENCIES.map((c) => (
                    <option key={c.code} value={c.code}>
                      {c.code}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="timezone">Timezone</Label>
                <select
                  id="timezone"
                  {...register("timezone")}
                  className="flex h-10 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-800 dark:bg-slate-950"
                >
                  {SUPPORTED_TIMEZONES.map((tz) => (
                    <option key={tz} value={tz}>
                      {tz}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="tax_rate">VAT / Tax (%)</Label>
                <Input id="tax_rate" type="number" step="0.01" min={0} {...register("tax_rate")} />
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Social Media & Delivery Preferences */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Social Channels</CardTitle>
            </CardHeader>
            <CardContent className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label htmlFor="whatsapp_number">WhatsApp Number</Label>
                <Input id="whatsapp_number" {...register("whatsapp_number")} />
              </div>
              <div className="space-y-1">
                <Label htmlFor="instagram_handle">Instagram</Label>
                <Input id="instagram_handle" {...register("instagram_handle")} />
              </div>
              <div className="space-y-1">
                <Label htmlFor="tiktok">TikTok</Label>
                <Input id="tiktok" {...register("tiktok")} />
              </div>
              <div className="space-y-1">
                <Label htmlFor="facebook">Facebook</Label>
                <Input id="facebook" {...register("facebook")} />
              </div>
              <div className="space-y-1">
                <Label htmlFor="twitter">X / Twitter</Label>
                <Input id="twitter" {...register("twitter")} />
              </div>
              <div className="space-y-1">
                <Label htmlFor="website">Website</Label>
                <Input id="website" {...register("website")} />
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Delivery Preferences</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="flex flex-wrap gap-5 text-xs font-medium">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    {...register("offers_pickup")}
                    className="h-4 w-4 rounded accent-violet-600"
                  />
                  Customer Pickup
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    {...register("offers_nationwide_delivery")}
                    className="h-4 w-4 rounded accent-violet-600"
                  />
                  Interstate Delivery
                </label>
              </div>
              <div className="grid grid-cols-3 gap-2.5">
                <div className="space-y-1">
                  <Label htmlFor="default_within_city_fee">Within-City Fee</Label>
                  <Input
                    id="default_within_city_fee"
                    type="number"
                    min={0}
                    {...register("default_within_city_fee")}
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="default_interstate_fee">Interstate Fee</Label>
                  <Input
                    id="default_interstate_fee"
                    type="number"
                    min={0}
                    {...register("default_interstate_fee")}
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="free_delivery_threshold">Free Above</Label>
                  <Input
                    id="free_delivery_threshold"
                    type="number"
                    min={0}
                    {...register("free_delivery_threshold")}
                  />
                </div>
              </div>
              <div className="space-y-1">
                <Label htmlFor="pickup_address">Pickup Address</Label>
                <Input id="pickup_address" {...register("pickup_address")} />
              </div>
              <div className="space-y-1">
                <Label htmlFor="estimated_delivery_window">Delivery Window</Label>
                <Input id="estimated_delivery_window" {...register("estimated_delivery_window")} />
              </div>
            </CardContent>
          </Card>
        </div>

        <div className="flex justify-end">
          <Button type="submit" size="lg" disabled={isSubmitting}>
            <Save className="h-4 w-4" />
            {isSubmitting ? "Saving Changes..." : "Save Workspace Settings"}
          </Button>
        </div>
      </form>
    </div>
  );
}
