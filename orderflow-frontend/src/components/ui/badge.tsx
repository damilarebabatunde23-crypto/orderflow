import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const badgeVariants = cva(
  "inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ring-inset transition-colors",
  {
    variants: {
      variant: {
        default:
          "bg-violet-50 text-violet-700 ring-violet-600/20 dark:bg-violet-950/70 dark:text-violet-300 dark:ring-violet-500/30",
        navy:
          "bg-slate-900 text-white ring-slate-900/20 dark:bg-slate-800 dark:text-slate-100",
        success:
          "bg-emerald-50 text-emerald-700 ring-emerald-600/20 dark:bg-emerald-950/70 dark:text-emerald-300",
        warning:
          "bg-amber-50 text-amber-800 ring-amber-600/20 dark:bg-amber-950/70 dark:text-amber-300",
        danger:
          "bg-rose-50 text-rose-700 ring-rose-600/20 dark:bg-rose-950/70 dark:text-rose-300",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  }
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLSpanElement>,
    VariantProps<typeof badgeVariants> {}

export function Badge({ className, variant, ...props }: BadgeProps) {
  return <span className={cn(badgeVariants({ variant }), className)} {...props} />;
}
