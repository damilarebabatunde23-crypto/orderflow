import type { ReactNode } from "react";

export function PageSkeleton() {
  return (
    <div className="space-y-5 animate-pulse" aria-busy="true" aria-label="Loading content">
      <div className="h-8 w-64 rounded-xl bg-slate-200/80 dark:bg-slate-800" />
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {[1, 2, 3, 4].map((k) => (
          <div
            key={k}
            className="h-28 rounded-2xl bg-slate-200/70 dark:bg-slate-800/70"
          />
        ))}
      </div>
      <div className="h-72 rounded-2xl bg-slate-200/60 dark:bg-slate-800/60" />
    </div>
  );
}

export function EmptyState({
  icon,
  title,
  description,
  action,
}: {
  icon: ReactNode;
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <div className="rounded-2xl border border-dashed border-[#E6E4F2] dark:border-[#2A2A4D] bg-white dark:bg-[#17172F] p-10 text-center flex flex-col items-center justify-center space-y-3">
      <div className="h-12 w-12 rounded-2xl bg-[#EEE9FF] dark:bg-[#261F4D] text-[#6C4CF1] flex items-center justify-center">
        {icon}
      </div>
      <h3 className="text-base font-extrabold text-[#17172F] dark:text-white">{title}</h3>
      <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md">{description}</p>
      {action && <div className="pt-1">{action}</div>}
    </div>
  );
}
