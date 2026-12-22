import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useQuery } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  ImagePlus,
  MapPin,
  Share2,
  Store,
  Truck,
} from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/app/AuthContext";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ThemeToggle } from "@/components/shared/ThemeToggle";
import { extractApiError } from "@/lib/apiClient";
import {
  checkSlugAvailability,
  completeOnboardingRequest,
  fetchCurrentBusiness,
} from "../api";
import {
  BUSINESS_CATEGORIES,
  NIGERIAN_STATES,
  SUPPORTED_CURRENCIES,
  SUPPORTED_TIMEZONES,
} from "../constants";
import {
  workspaceProfileSchema,
  type WorkspaceProfileFormValues,
} from "../schemas";

const STEPS = [
  { id: 1, title: "Brand & Store Link", icon: Store },
  { id: 2, title: "Contact & Location", icon: MapPin },
  { id: 3, title: "Social Channels", icon: Share2 },
  { id: 4, title: "Delivery Setup", icon: Truck },
] as const;

function toSlug(text: string): string {
  return text
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, "")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-");
}

export function OnboardingWizardPage() {
  const { refreshUser } = useAuth();
  const navigate = useNavigate();
  const [step, setStep] = useState<number>(1);
  const [logoFile, setLogoFile] = useState<File | null>(null);
  const [logoPreview, setLogoPreview] = useState<string>("");

  const { data: currentBiz, isLoading } = useQuery({
    queryKey: ["onboarding-business"],
    queryFn: fetchCurrentBusiness,
  });

  const {
    register,
    handleSubmit,
    watch,
    setValue,
    reset,
    trigger,
    formState: { errors, isSubmitting },
  } = useForm<WorkspaceProfileFormValues>({
    resolver: zodResolver(workspaceProfileSchema),
    defaultValues: {
      name: "",
      slug: "",
      category: "Fashion & Apparel",
      description: "",
      phone: "",
      email: "",
      address: "",
      state: "Lagos",
      city: "",
      currency: "NGN",
      timezone: "Africa/Lagos",
      tax_rate: 0,
      whatsapp_number: "",
      instagram_handle: "",
      tiktok: "",
      facebook: "",
      twitter: "",
      website: "",
      offers_pickup: true,
      pickup_address: "",
      offers_nationwide_delivery: true,
      default_within_city_fee: 2500,
      default_interstate_fee: 5000,
      free_delivery_threshold: 0,
      estimated_delivery_window: "1-3 business days",
    },
  });

  useEffect(() => {
    if (currentBiz) {
      const prefs = currentBiz.delivery_preferences || {};
      const socials = currentBiz.social_links || {};
      reset({
        name: currentBiz.name || "",
        slug: currentBiz.slug || toSlug(currentBiz.name || ""),
        category: currentBiz.category || "Fashion & Apparel",
        description: currentBiz.description || "",
        phone: currentBiz.phone || "",
        email: currentBiz.email || "",
        address: currentBiz.address || "",
        state: currentBiz.state || "Lagos",
        city: currentBiz.city || "",
        currency: currentBiz.currency || "NGN",
        timezone: currentBiz.timezone || "Africa/Lagos",
        tax_rate: Number(currentBiz.tax_rate || 0),
        whatsapp_number: currentBiz.whatsapp_number || "",
        instagram_handle: currentBiz.instagram_handle || "",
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
      if (currentBiz.resolved_logo_url) {
        setLogoPreview(currentBiz.resolved_logo_url);
      }
    }
  }, [currentBiz, reset]);

  const watchedSlug = watch("slug");
  const offersPickup = watch("offers_pickup");

  const slugQuery = useQuery({
    queryKey: ["slug-check", watchedSlug],
    queryFn: () => checkSlugAvailability(watchedSlug),
    enabled: Boolean(watchedSlug && watchedSlug.length >= 2),
  });

  const handleNext = async () => {
    let valid = false;
    if (step === 1) {
      valid = await trigger(["name", "slug", "category", "description"]);
      if (valid && slugQuery.data && !slugQuery.data.available) {
        toast.error("Please choose an available storefront slug.");
        return;
      }
    } else if (step === 2) {
      valid = await trigger(["phone", "email", "address", "state", "city", "currency", "timezone"]);
    } else if (step === 3) {
      valid = await trigger(["whatsapp_number", "instagram_handle", "tiktok", "facebook", "website"]);
    }
    if (valid) setStep((s) => Math.min(4, s + 1));
  };

  const onSubmit = async (values: WorkspaceProfileFormValues) => {
    try {
      const updated = await completeOnboardingRequest(values, logoFile);
      await refreshUser();
      toast.success(`Storefront ready at orderflow.ng/store/${updated.slug}!`);
      navigate("/dashboard");
    } catch (err) {
      toast.error(extractApiError(err, "Could not complete onboarding."));
    }
  };

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center text-sm text-slate-500">
        Preparing your business workspace...
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-[#070B19] text-slate-900 dark:text-slate-100 flex flex-col">
      <header className="h-16 bg-white dark:bg-slate-900 border-b border-slate-200/80 dark:border-slate-800 px-6 flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <img src="/orderflow-icon.png" alt="OrderFlow NG" className="h-8 w-8 rounded-lg" />
          <div>
            <span className="font-extrabold text-sm block leading-none">OrderFlow NG</span>
            <span className="text-[11px] text-violet-600 dark:text-violet-400 font-medium">
              Workspace Setup Wizard
            </span>
          </div>
        </div>
        <ThemeToggle />
      </header>

      <main className="flex-1 max-w-3xl w-full mx-auto px-4 sm:px-6 py-8 space-y-6">
        {/* Stepper */}
        <div className="grid grid-cols-4 gap-2">
          {STEPS.map((s) => {
            const Icon = s.icon;
            const active = step === s.id;
            const done = step > s.id;
            return (
              <div
                key={s.id}
                className={`rounded-2xl border p-3 flex items-center gap-2.5 transition ${
                  active
                    ? "border-violet-600 bg-violet-50/70 dark:bg-violet-950/40"
                    : done
                    ? "border-emerald-500/40 bg-emerald-50/50 dark:bg-emerald-950/20"
                    : "border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900"
                }`}
              >
                <div
                  className={`h-8 w-8 rounded-xl flex items-center justify-center shrink-0 ${
                    active
                      ? "bg-violet-600 text-white"
                      : done
                      ? "bg-emerald-600 text-white"
                      : "bg-slate-100 dark:bg-slate-800 text-slate-500"
                  }`}
                >
                  {done ? <Check className="h-4 w-4" /> : <Icon className="h-4 w-4" />}
                </div>
                <div className="min-w-0 hidden sm:block">
                  <p className="text-[10px] uppercase font-bold text-slate-400">Step {s.id}</p>
                  <p className="text-xs font-bold truncate">{s.title}</p>
                </div>
              </div>
            );
          })}
        </div>

        <Card>
          <CardHeader>
            <CardTitle className="text-xl">{STEPS[step - 1].title}</CardTitle>
            <CardDescription>
              {step === 1 &&
                "Choose your store name, category, logo, and unique public storefront link."}
              {step === 2 &&
                "Add your Nigerian state, city, contact details, currency, and timezone."}
              {step === 3 &&
                "Connect your WhatsApp, Instagram, TikTok, and social selling channels."}
              {step === 4 &&
                "Set your pickup options and default within-city & interstate delivery charges."}
            </CardDescription>
          </CardHeader>

          <CardContent>
            <form onSubmit={handleSubmit(onSubmit)} className="space-y-5" noValidate>
              {step === 1 && (
                <div className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="space-y-1.5">
                      <Label htmlFor="name">Business Name *</Label>
                      <Input
                        id="name"
                        placeholder="e.g. Lara's Fashion"
                        {...register("name", {
                          onChange: (e) => {
                            const nextSlug = toSlug(e.target.value);
                            if (nextSlug) setValue("slug", nextSlug, { shouldValidate: true });
                          },
                        })}
                      />
                      {errors.name && (
                        <p className="text-xs text-rose-600">{errors.name.message}</p>
                      )}
                    </div>

                    <div className="space-y-1.5">
                      <Label htmlFor="category">Business Category *</Label>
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
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="slug">Public Storefront Link *</Label>
                    <div className="flex items-center rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 overflow-hidden">
                      <span className="px-3 text-xs font-mono text-slate-500 select-none">
                        orderflow.ng/store/
                      </span>
                      <input
                        id="slug"
                        {...register("slug")}
                        className="flex-1 h-10 bg-white dark:bg-slate-950 px-3 text-sm font-mono focus:outline-none"
                        placeholder="laras-fashion"
                      />
                    </div>
                    {errors.slug && (
                      <p className="text-xs text-rose-600">{errors.slug.message}</p>
                    )}
                    {slugQuery.data && (
                      <div className="text-xs mt-1">
                        {slugQuery.data.available ? (
                          <span className="inline-flex items-center gap-1 text-emerald-600 font-semibold">
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            orderflow.ng/store/{slugQuery.data.slug} is available!
                          </span>
                        ) : (
                          <span className="text-amber-600 font-medium">
                            That link is taken.{" "}
                            <button
                              type="button"
                              onClick={() =>
                                setValue("slug", slugQuery.data.suggestion, {
                                  shouldValidate: true,
                                })
                              }
                              className="underline font-bold cursor-pointer"
                            >
                              Use {slugQuery.data.suggestion}
                            </button>
                          </span>
                        )}
                      </div>
                    )}
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="description">Business Description</Label>
                    <textarea
                      id="description"
                      rows={3}
                      placeholder="Tell customers what you sell and why they love your brand..."
                      {...register("description")}
                      className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm dark:border-slate-800 dark:bg-slate-950 focus:border-violet-600 focus:outline-none"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label>Business Logo (Upload from Device)</Label>
                    <div className="flex items-center gap-4">
                      {logoPreview && (
                        <img
                          src={logoPreview}
                          alt="Business logo preview"
                          className="h-16 w-16 rounded-2xl object-cover border border-slate-200 dark:border-slate-800 shrink-0"
                        />
                      )}
                      <label className="flex-1 flex flex-col items-center justify-center border-2 border-dashed border-violet-300 dark:border-violet-800 rounded-2xl p-4 bg-violet-50/40 dark:bg-violet-950/20 hover:border-violet-500 cursor-pointer transition">
                        <ImagePlus className="h-5 w-5 text-violet-600 mb-1" />
                        <span className="text-xs font-semibold text-violet-800 dark:text-violet-300">
                          {logoFile ? logoFile.name : "Click to upload your store logo"}
                        </span>
                        <span className="text-[11px] text-slate-500">PNG, JPG or WEBP (max 5 MB)</span>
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
              )}

              {step === 2 && (
                <div className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="space-y-1.5">
                      <Label htmlFor="phone">Business Phone Number *</Label>
                      <Input id="phone" placeholder="+2348012345678" {...register("phone")} />
                      {errors.phone && (
                        <p className="text-xs text-rose-600">{errors.phone.message}</p>
                      )}
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="email">Business Email *</Label>
                      <Input
                        id="email"
                        type="email"
                        placeholder="orders@larasfashion.ng"
                        {...register("email")}
                      />
                      {errors.email && (
                        <p className="text-xs text-rose-600">{errors.email.message}</p>
                      )}
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="address">Business Street Address *</Label>
                    <Input
                      id="address"
                      placeholder="14 Admiralty Way, Lekki Phase 1"
                      {...register("address")}
                    />
                    {errors.address && (
                      <p className="text-xs text-rose-600">{errors.address.message}</p>
                    )}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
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
                      <Input
                        id="city"
                        placeholder="e.g. Lekki, Ikeja, Wuse, Port Harcourt"
                        {...register("city")}
                      />
                      {errors.city && (
                        <p className="text-xs text-rose-600">{errors.city.message}</p>
                      )}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="space-y-1.5">
                      <Label htmlFor="currency">Store Currency</Label>
                      <select
                        id="currency"
                        {...register("currency")}
                        className="flex h-10 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-800 dark:bg-slate-950"
                      >
                        {SUPPORTED_CURRENCIES.map((c) => (
                          <option key={c.code} value={c.code}>
                            {c.label}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="timezone">Preferred Timezone</Label>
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
                  </div>
                </div>
              )}

              {step === 3 && (
                <div className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="space-y-1.5">
                      <Label htmlFor="whatsapp_number">WhatsApp Business Number</Label>
                      <Input
                        id="whatsapp_number"
                        placeholder="2348012345678"
                        {...register("whatsapp_number")}
                      />
                      <p className="text-[11px] text-slate-500">
                        International format without + (used for click-to-WhatsApp order links).
                      </p>
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="instagram_handle">Instagram Handle</Label>
                      <Input
                        id="instagram_handle"
                        placeholder="@larasfashion.ng"
                        {...register("instagram_handle")}
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="space-y-1.5">
                      <Label htmlFor="tiktok">TikTok Handle</Label>
                      <Input id="tiktok" placeholder="@larasfashion" {...register("tiktok")} />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="facebook">Facebook Page</Label>
                      <Input
                        id="facebook"
                        placeholder="facebook.com/larasfashion"
                        {...register("facebook")}
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="space-y-1.5">
                      <Label htmlFor="twitter">X / Twitter Handle</Label>
                      <Input id="twitter" placeholder="@larasfashion" {...register("twitter")} />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="website">External Website (Optional)</Label>
                      <Input
                        id="website"
                        placeholder="https://larasfashion.ng"
                        {...register("website")}
                      />
                    </div>
                  </div>
                </div>
              )}

              {step === 4 && (
                <div className="space-y-4">
                  <div className="flex flex-wrap gap-6 text-sm">
                    <label className="flex items-center gap-2 cursor-pointer font-medium">
                      <input
                        type="checkbox"
                        {...register("offers_pickup")}
                        className="h-4 w-4 rounded accent-violet-600"
                      />
                      Allow Customer Store Pickup
                    </label>
                    <label className="flex items-center gap-2 cursor-pointer font-medium">
                      <input
                        type="checkbox"
                        {...register("offers_nationwide_delivery")}
                        className="h-4 w-4 rounded accent-violet-600"
                      />
                      Offer Interstate / Nationwide Delivery
                    </label>
                  </div>

                  {offersPickup && (
                    <div className="space-y-1.5">
                      <Label htmlFor="pickup_address">Customer Pickup Address</Label>
                      <Input
                        id="pickup_address"
                        placeholder="Suite B4, Lekki Mall, Lagos"
                        {...register("pickup_address")}
                      />
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div className="space-y-1.5">
                      <Label htmlFor="default_within_city_fee">Within-City Delivery Fee</Label>
                      <Input
                        id="default_within_city_fee"
                        type="number"
                        min={0}
                        {...register("default_within_city_fee")}
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="default_interstate_fee">Interstate Delivery Fee</Label>
                      <Input
                        id="default_interstate_fee"
                        type="number"
                        min={0}
                        {...register("default_interstate_fee")}
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="free_delivery_threshold">
                        Free Delivery Above (0 = Off)
                      </Label>
                      <Input
                        id="free_delivery_threshold"
                        type="number"
                        min={0}
                        {...register("free_delivery_threshold")}
                      />
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="estimated_delivery_window">Estimated Delivery Timeframe</Label>
                    <Input
                      id="estimated_delivery_window"
                      placeholder="Same-day in Lagos, 2-4 business days interstate"
                      {...register("estimated_delivery_window")}
                    />
                  </div>
                </div>
              )}

              {/* Wizard Footer Buttons */}
              <div className="pt-4 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between">
                {step > 1 ? (
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setStep((s) => Math.max(1, s - 1))}
                  >
                    <ArrowLeft className="h-4 w-4" />
                    Previous
                  </Button>
                ) : (
                  <div />
                )}

                {step < 4 ? (
                  <Button type="button" onClick={handleNext}>
                    Continue
                    <ArrowRight className="h-4 w-4" />
                  </Button>
                ) : (
                  <Button type="submit" disabled={isSubmitting}>
                    {isSubmitting ? "Launching Workspace..." : "Complete Setup & Open Dashboard"}
                    <Check className="h-4 w-4" />
                  </Button>
                )}
              </div>
            </form>
          </CardContent>
        </Card>
      </main>
    </div>
  );
}
