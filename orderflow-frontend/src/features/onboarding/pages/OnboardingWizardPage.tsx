import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";
import { ArrowRight, CheckCircle2, Store } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/app/AuthContext";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ThemeToggle } from "@/components/shared/ThemeToggle";
import { extractApiError } from "@/lib/apiClient";
import { completeOnboardingRequest, fetchCurrentBusiness } from "../api";
import { BUSINESS_CATEGORIES, NIGERIAN_STATES } from "../constants";

function toSlug(text: string): string {
  return text
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, "")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-");
}

export function OnboardingWizardPage() {
  const { user, refreshUser } = useAuth();
  const navigate = useNavigate();
  const [category, setCategory] = useState("Fashion & Apparel");
  const [state, setState] = useState("Lagos");
  const [whatsappNumber, setWhatsappNumber] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  const { data: currentBiz, isLoading } = useQuery({
    queryKey: ["onboarding-business"],
    queryFn: fetchCurrentBusiness,
  });

  useEffect(() => {
    if (currentBiz) {
      setCategory(currentBiz.category || "Fashion & Apparel");
      setState(currentBiz.state || "Lagos");
      setWhatsappNumber(currentBiz.whatsapp_number || currentBiz.phone || "");
    }
  }, [currentBiz]);

  const storeName = currentBiz?.name || user?.businesses[0]?.name || "Your Store";
  const slug = currentBiz?.slug || user?.businesses[0]?.slug || toSlug(storeName);

  const handleFinish = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    try {
      const prefs = currentBiz?.delivery_preferences || {};
      const socials = currentBiz?.social_links || {};
      const updated = await completeOnboardingRequest({
        name: storeName,
        slug,
        category,
        description: currentBiz?.description || "",
        phone: currentBiz?.phone || whatsappNumber || "",
        email: currentBiz?.email || user?.email || "",
        address: currentBiz?.address || "",
        state,
        city: currentBiz?.city || state,
        currency: currentBiz?.currency || "NGN",
        timezone: currentBiz?.timezone || "Africa/Lagos",
        tax_rate: Number(currentBiz?.tax_rate || 0),
        whatsapp_number: whatsappNumber.trim(),
        instagram_handle: currentBiz?.instagram_handle || "",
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
      await refreshUser();
      toast.success(`Your store is ready! Share /store/${updated.slug}`);
      navigate("/dashboard");
    } catch (err) {
      toast.error(extractApiError(err, "Could not save quick setup."));
    } finally {
      setIsSubmitting(false);
    }
  };

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center text-sm text-slate-500">
        Preparing your store...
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
              Quick Setup
            </span>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="ghost" size="sm" onClick={() => navigate("/dashboard")}>
            Skip for now
          </Button>
          <ThemeToggle />
        </div>
      </header>

      <main className="flex-1 max-w-lg w-full mx-auto px-4 sm:px-6 py-10 flex items-start sm:items-center">
        <Card className="w-full rounded-2xl border-slate-200/80 dark:border-slate-800 shadow-sm">
          <CardHeader className="space-y-3">
            <div className="inline-flex items-center gap-2 w-fit rounded-full bg-emerald-50 dark:bg-emerald-950/40 px-3 py-1 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
              <CheckCircle2 className="h-3.5 w-3.5" />
              Workspace created
            </div>
            <div>
              <CardTitle className="text-xl font-extrabold">
                Quick setup for {storeName}
              </CardTitle>
              <CardDescription className="mt-1">
                Just 3 quick details — you can add your logo, delivery fees, and social links anytime in Settings.
              </CardDescription>
            </div>
            <div className="flex items-center gap-2 rounded-xl border border-violet-200 dark:border-violet-900/60 bg-violet-50/70 dark:bg-violet-950/30 px-3.5 py-2.5 text-xs">
              <Store className="h-4 w-4 text-violet-600 dark:text-violet-400 shrink-0" />
              <span className="text-slate-600 dark:text-slate-300 truncate">
                Your store link:{" "}
                <strong className="text-violet-700 dark:text-violet-300">
                  {window.location.host}/store/{slug}
                </strong>
              </span>
            </div>
          </CardHeader>

          <CardContent>
            <form onSubmit={handleFinish} className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="category">What do you sell?</Label>
                <select
                  id="category"
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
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
                <Label htmlFor="state">State</Label>
                <select
                  id="state"
                  value={state}
                  onChange={(e) => setState(e.target.value)}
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
                <Label htmlFor="whatsapp_number">WhatsApp Number (Optional)</Label>
                <Input
                  id="whatsapp_number"
                  placeholder="e.g. 08012345678"
                  value={whatsappNumber}
                  onChange={(e) => setWhatsappNumber(e.target.value)}
                />
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Used so customers can reach you from your storefront.
                </p>
              </div>

              <div className="pt-2 flex flex-col sm:flex-row gap-2.5">
                <Button type="submit" size="lg" className="flex-1" disabled={isSubmitting}>
                  {isSubmitting ? "Saving..." : "Go to Dashboard"}
                  <ArrowRight className="h-4 w-4" />
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="lg"
                  onClick={() => navigate("/dashboard")}
                  disabled={isSubmitting}
                >
                  Skip for now
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      </main>
    </div>
  );
}
