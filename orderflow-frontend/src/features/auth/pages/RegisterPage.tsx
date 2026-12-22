import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Link, useNavigate } from "react-router-dom";
import { ArrowRight } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/app/AuthContext";
import { AuthLayout } from "@/layouts/AuthLayout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { extractApiError } from "@/lib/apiClient";
import { registerSchema, type RegisterFormValues } from "../schemas";

export function RegisterPage() {
  const { register: registerAccount } = useAuth();
  const navigate = useNavigate();

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<RegisterFormValues>({
    resolver: zodResolver(registerSchema),
    defaultValues: {
      first_name: "",
      last_name: "",
      business_name: "",
      email: "",
      phone: "",
      whatsapp_number: "",
      instagram_handle: "",
      currency: "NGN",
      password: "",
    },
  });

  const onSubmit = async (values: RegisterFormValues) => {
    try {
      const user = await registerAccount(values);
      toast.success(`Workspace created for ${user.businesses[0]?.name || "your store"}! Let's complete setup.`);
      navigate("/onboarding");
    } catch (err) {
      toast.error(extractApiError(err, "Could not create your account."));
    }
  };

  return (
    <AuthLayout>
      <div className="w-full max-w-lg space-y-6">
        <div>
          <h2 className="text-2xl font-extrabold text-slate-900 dark:text-white tracking-tight">
            Create your OrderFlow NG workspace
          </h2>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Start your 14-day free trial and get your public storefront slug instantly.
          </p>
        </div>

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="first_name">First Name</Label>
              <Input id="first_name" placeholder="Lara" {...register("first_name")} />
              {errors.first_name && (
                <p className="text-xs text-rose-600">{errors.first_name.message}</p>
              )}
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="last_name">Last Name</Label>
              <Input id="last_name" placeholder="Adeyemi" {...register("last_name")} />
              {errors.last_name && (
                <p className="text-xs text-rose-600">{errors.last_name.message}</p>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-2 space-y-1.5">
              <Label htmlFor="business_name">Business / Store Name</Label>
              <Input
                id="business_name"
                placeholder="e.g. Lara's Fashion House"
                {...register("business_name")}
              />
              {errors.business_name && (
                <p className="text-xs text-rose-600">{errors.business_name.message}</p>
              )}
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="currency">Currency</Label>
              <select
                id="currency"
                {...register("currency")}
                className="flex h-10 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-800 dark:bg-slate-950"
              >
                <option value="NGN">NGN (₦)</option>
                <option value="USD">USD ($)</option>
                <option value="GHS">GHS (₵)</option>
                <option value="KES">KES (KSh)</option>
                <option value="GBP">GBP (£)</option>
                <option value="EUR">EUR (€)</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="email">Email Address</Label>
              <Input
                id="email"
                type="email"
                placeholder="lara@larasfashion.ng"
                {...register("email")}
              />
              {errors.email && <p className="text-xs text-rose-600">{errors.email.message}</p>}
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="phone">Phone Number</Label>
              <Input id="phone" placeholder="+2348012345678" {...register("phone")} />
              {errors.phone && <p className="text-xs text-rose-600">{errors.phone.message}</p>}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="whatsapp_number">WhatsApp Number (Optional)</Label>
              <Input
                id="whatsapp_number"
                placeholder="2348012345678"
                {...register("whatsapp_number")}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="instagram_handle">Instagram Handle (Optional)</Label>
              <Input
                id="instagram_handle"
                placeholder="@larasfashion.ng"
                {...register("instagram_handle")}
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="password">Password</Label>
            <Input
              id="password"
              type="password"
              placeholder="At least 8 characters with letters & numbers"
              {...register("password")}
            />
            {errors.password && (
              <p className="text-xs text-rose-600">{errors.password.message}</p>
            )}
          </div>

          <Button type="submit" size="lg" className="w-full" disabled={isSubmitting}>
            {isSubmitting ? "Creating workspace..." : "Create Business Workspace"}
            <ArrowRight className="h-4 w-4" />
          </Button>
        </form>

        <p className="text-center text-sm text-slate-500 dark:text-slate-400">
          Already have an account?{" "}
          <Link
            to="/login"
            className="font-semibold text-violet-600 hover:text-violet-700 dark:text-violet-400 hover:underline"
          >
            Sign in
          </Link>
        </p>
      </div>
    </AuthLayout>
  );
}
