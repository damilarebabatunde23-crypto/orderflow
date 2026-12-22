import { Link } from "react-router-dom";
import { MailCheck } from "lucide-react";
import { AuthLayout } from "@/layouts/AuthLayout";
import { Button } from "@/components/ui/button";

export function VerifyEmailPage() {
  return (
    <AuthLayout>
      <div className="w-full max-w-md space-y-6 text-center">
        <div className="h-14 w-14 rounded-2xl bg-[#EEE9FF] dark:bg-[#261F4D] text-[#6C4CF1] flex items-center justify-center mx-auto">
          <MailCheck className="h-7 w-7" />
        </div>
        <div>
          <h2 className="text-2xl font-extrabold text-[#17172F] dark:text-white tracking-tight">
            Email Verification
          </h2>
          <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
            Your OrderFlow NG account email verification link is handled securely via your email
            provider. Once verified, you can proceed straight to your business workspace.
          </p>
        </div>
        <div className="flex flex-col gap-2.5">
          <Button asChild size="lg" className="w-full">
            <Link to="/dashboard">Continue to Workspace</Link>
          </Button>
          <Button asChild variant="outline" className="w-full">
            <Link to="/login">Back to Sign In</Link>
          </Button>
        </div>
      </div>
    </AuthLayout>
  );
}
