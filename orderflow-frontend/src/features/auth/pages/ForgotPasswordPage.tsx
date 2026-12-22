import { useState } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, Mail, Send } from "lucide-react";
import { toast } from "sonner";
import { AuthLayout } from "@/layouts/AuthLayout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { apiClient, extractApiError } from "@/lib/apiClient";

export function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim()) return;
    setBusy(true);
    try {
      await apiClient.post("/auth/forgot-password/", { email: email.trim() });
      setSubmitted(true);
      toast.success("If an account exists for that email, reset instructions have been sent.");
    } catch (err) {
      toast.error(extractApiError(err, "Could not request password reset."));
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthLayout>
      <div className="w-full max-w-md space-y-6">
        <div>
          <h2 className="text-2xl font-extrabold text-[#17172F] dark:text-white tracking-tight">
            Reset your password
          </h2>
          <p className="mt-1.5 text-sm text-slate-500 dark:text-slate-400">
            Enter your registered business email and we&apos;ll send a secure reset link.
          </p>
        </div>

        {submitted ? (
          <div className="rounded-2xl bg-[#EEE9FF] dark:bg-[#261F4D] border border-[#6C4CF1]/30 p-5 text-xs text-[#17172F] dark:text-slate-100 space-y-2">
            <p className="font-bold">Check your inbox</p>
            <p>
              We&apos;ve sent password reset instructions to <strong>{email}</strong>. Click the
              link inside to choose a new password.
            </p>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="reset-email">Email Address</Label>
              <div className="relative">
                <Mail className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <Input
                  id="reset-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="vendor@yourstore.ng"
                  className="pl-10"
                />
              </div>
            </div>
            <Button type="submit" size="lg" className="w-full" disabled={busy}>
              {busy ? "Sending..." : "Send Reset Link"}
              <Send className="h-4 w-4" />
            </Button>
          </form>
        )}

        <Link
          to="/login"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#6C4CF1] hover:underline"
        >
          <ArrowLeft className="h-3.5 w-3.5" /> Back to Sign In
        </Link>
      </div>
    </AuthLayout>
  );
}
