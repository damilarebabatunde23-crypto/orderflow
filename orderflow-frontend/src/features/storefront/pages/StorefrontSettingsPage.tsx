import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, Copy, ExternalLink, ImagePlus, Save, Store } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { extractApiError } from "@/lib/apiClient";
import {
  fetchSellerStorefrontConfig,
  updateSellerStorefrontConfig,
} from "../api";
import {
  storefrontSettingsSchema,
  type StorefrontSettingsFormValues,
} from "../schemas";

const ACCENT_PRESETS = ["#5B21B6", "#0B132B", "#047857", "#BE123C", "#1D4ED8", "#B45309"];

export function StorefrontSettingsPage() {
  const queryClient = useQueryClient();
  const [bannerFile, setBannerFile] = useState<File | null>(null);
  const [bannerPreview, setBannerPreview] = useState("");
  const [copied, setCopied] = useState(false);

  const { data: config, isLoading } = useQuery({
    queryKey: ["seller-storefront-config"],
    queryFn: fetchSellerStorefrontConfig,
  });

  const {
    register,
    handleSubmit,
    watch,
    setValue,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<StorefrontSettingsFormValues>({
    resolver: zodResolver(storefrontSettingsSchema),
  });

  useEffect(() => {
    if (config) {
      reset({
        tagline: config.tagline || "",
        welcome_message: config.welcome_message || "",
        accent_color: config.accent_color || "#5B21B6",
        delivery_fee_flat: Number(config.delivery_fee_flat || 0),
        free_delivery_threshold: Number(config.free_delivery_threshold || 0),
        show_out_of_stock: config.show_out_of_stock,
        enable_online_checkout: config.enable_online_checkout,
        enable_whatsapp_checkout: config.enable_whatsapp_checkout,
        is_published: config.is_published,
      });
      if (config.banner_image_url) {
        setBannerPreview(config.banner_image_url);
      }
    }
  }, [config, reset]);

  const currentAccent = watch("accent_color") || "#5B21B6";

  const onSubmit = async (values: StorefrontSettingsFormValues) => {
    try {
      await updateSellerStorefrontConfig(values, bannerFile);
      setBannerFile(null);
      await queryClient.invalidateQueries({ queryKey: ["seller-storefront-config"] });
      toast.success("Storefront appearance & checkout settings saved.");
    } catch (err) {
      toast.error(extractApiError(err, "Could not update storefront settings."));
    }
  };

  if (isLoading || !config) {
    return <p className="text-sm text-slate-500">Loading storefront customization...</p>;
  }

  const liveUrl = `${window.location.origin}/store/${config.business_slug}`;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight">Online Storefront</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Customize your public mobile shop, upload a hero banner, and share your link with
            customers.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => {
              navigator.clipboard.writeText(liveUrl);
              setCopied(true);
              setTimeout(() => setCopied(false), 1800);
            }}
          >
            {copied ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
            {copied ? "Copied Link" : "Copy Store Link"}
          </Button>
          <a
            href={`/store/${config.business_slug}`}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg bg-violet-600 hover:bg-violet-700 text-white text-xs font-bold"
          >
            Open Live Shop <ExternalLink className="h-3.5 w-3.5" />
          </a>
        </div>
      </div>

      <form onSubmit={handleSubmit(onSubmit)} className="space-y-6" noValidate>
        <Card>
          <CardHeader>
            <div className="flex items-center gap-2">
              <Store className="h-4 w-4 text-violet-600" />
              <CardTitle className="text-base">Storefront Branding &amp; Hero Banner</CardTitle>
            </div>
            <CardDescription>
              Public URL: <span className="font-mono">{liveUrl}</span>
            </CardDescription>
          </CardHeader>

          <CardContent className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label htmlFor="sf_tagline">Storefront Headline / Tagline</Label>
                <Input
                  id="sf_tagline"
                  placeholder="Shop our latest ready-to-wear collection"
                  {...register("tagline")}
                />
              </div>

              <div className="space-y-1.5">
                <Label>Brand Accent Color</Label>
                <div className="flex items-center gap-2">
                  {ACCENT_PRESETS.map((hex) => (
                    <button
                      key={hex}
                      type="button"
                      onClick={() => setValue("accent_color", hex, { shouldValidate: true })}
                      style={{ backgroundColor: hex }}
                      className={`h-8 w-8 rounded-full border-2 transition cursor-pointer ${
                        currentAccent.toUpperCase() === hex
                          ? "border-slate-900 dark:border-white scale-110"
                          : "border-transparent"
                      }`}
                    />
                  ))}
                  <input
                    type="color"
                    value={currentAccent}
                    onChange={(e) =>
                      setValue("accent_color", e.target.value, { shouldValidate: true })
                    }
                    className="h-8 w-10 rounded cursor-pointer border border-slate-200"
                  />
                </div>
                {errors.accent_color && (
                  <p className="text-xs text-rose-600">{errors.accent_color.message}</p>
                )}
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="sf_welcome">Welcome Message</Label>
              <textarea
                id="sf_welcome"
                rows={2}
                placeholder="Order directly online — nationwide delivery across Nigeria."
                {...register("welcome_message")}
                className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 px-3.5 py-2 text-sm focus:border-violet-600 focus:outline-none"
              />
            </div>

            <div className="space-y-1.5">
              <Label>Hero Banner Photo (Upload from Device)</Label>
              <div className="flex flex-col sm:flex-row sm:items-center gap-4">
                {bannerPreview && (
                  <img
                    src={bannerPreview}
                    alt="Storefront banner"
                    className="h-20 w-36 rounded-xl object-cover border border-slate-200 dark:border-slate-800 shrink-0"
                  />
                )}
                <label className="flex-1 flex items-center justify-center gap-2 px-4 py-4 rounded-2xl border-2 border-dashed border-violet-300 dark:border-violet-800 bg-violet-50/40 dark:bg-violet-950/20 text-xs font-semibold text-violet-800 dark:text-violet-300 cursor-pointer hover:border-violet-500 transition">
                  <ImagePlus className="h-4 w-4" />
                  <span>
                    {bannerFile ? bannerFile.name : "Click to upload storefront banner image"}
                  </span>
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    className="hidden"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (file) {
                        setBannerFile(file);
                        setBannerPreview(URL.createObjectURL(file));
                      }
                    }}
                  />
                </label>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Checkout &amp; Catalogue Visibility</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label htmlFor="sf_fee">Default Delivery Fee ({config.currency})</Label>
                <Input
                  id="sf_fee"
                  type="number"
                  min={0}
                  {...register("delivery_fee_flat")}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="sf_free">
                  Free Delivery Threshold ({config.currency}, 0 = Off)
                </Label>
                <Input
                  id="sf_free"
                  type="number"
                  min={0}
                  {...register("free_delivery_threshold")}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 text-xs font-semibold">
              <label className="flex items-center gap-2.5 p-3 rounded-xl border border-slate-200 dark:border-slate-800 cursor-pointer">
                <input
                  type="checkbox"
                  {...register("is_published")}
                  className="h-4 w-4 rounded accent-violet-600"
                />
                Publish Storefront Online
              </label>

              <label className="flex items-center gap-2.5 p-3 rounded-xl border border-slate-200 dark:border-slate-800 cursor-pointer">
                <input
                  type="checkbox"
                  {...register("show_out_of_stock")}
                  className="h-4 w-4 rounded accent-violet-600"
                />
                Display Sold-Out Items (Marked Sold Out)
              </label>

              <label className="flex items-center gap-2.5 p-3 rounded-xl border border-slate-200 dark:border-slate-800 cursor-pointer">
                <input
                  type="checkbox"
                  {...register("enable_online_checkout")}
                  className="h-4 w-4 rounded accent-violet-600"
                />
                Enable Online Cart &amp; Paystack Checkout
              </label>

              <label className="flex items-center gap-2.5 p-3 rounded-xl border border-slate-200 dark:border-slate-800 cursor-pointer">
                <input
                  type="checkbox"
                  {...register("enable_whatsapp_checkout")}
                  className="h-4 w-4 rounded accent-violet-600"
                />
                Enable WhatsApp Product &amp; Order Sharing
              </label>
            </div>
          </CardContent>
        </Card>

        <div className="flex justify-end">
          <Button type="submit" size="lg" disabled={isSubmitting}>
            <Save className="h-4 w-4" />
            {isSubmitting ? "Saving..." : "Save Storefront Settings"}
          </Button>
        </div>
      </form>
    </div>
  );
}
