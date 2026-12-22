import { useState } from "react";
import { NavLink, Outlet, useNavigate } from "react-router-dom";
import {
  BarChart3,
  Boxes,
  Contact,
  CreditCard,
  Crown,
  ExternalLink,
  LayoutDashboard,
  LifeBuoy,
  LogOut,
  Menu,
  MessageCircle,
  Package,
  Receipt,
  Search,
  Settings,
  ShieldCheck,
  ShoppingBag,
  Store,
  Tag,
  Truck,
  Users,
  X,
} from "lucide-react";
import { useAuth } from "@/app/AuthContext";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ThemeToggle } from "@/components/shared/ThemeToggle";
import { NotificationBell } from "@/features/notifications/NotificationBell";
import { ROLE_LABELS } from "@/lib/permissions";
import type { PermissionCode } from "@/types/api";

interface NavItem {
  to: string;
  label: string;
  icon: typeof LayoutDashboard;
  end?: boolean;
  permission?: PermissionCode;
  adminOnly?: boolean;
}

export function DashboardLayout() {
  const { user, activeBusiness, logout, switchBusiness, can } = useAuth();
  const navigate = useNavigate();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [quickSearch, setQuickSearch] = useState("");

  const navItems: NavItem[] = [
    {
      to: "/dashboard",
      label: "Workspace Overview",
      icon: LayoutDashboard,
      end: true,
    },
    {
      to: "/dashboard/orders",
      label: "Orders",
      icon: ShoppingBag,
      permission: "orders.view",
    },
    {
      to: "/dashboard/customers",
      label: "Customers (CRM)",
      icon: Contact,
      permission: "customers.view",
    },
    {
      to: "/dashboard/payments",
      label: "Payments & Refunds",
      icon: CreditCard,
      permission: "payments.view",
    },
    {
      to: "/dashboard/deliveries",
      label: "Deliveries & Riders",
      icon: Truck,
      permission: "deliveries.view",
    },
    {
      to: "/dashboard/expenses",
      label: "Expenses",
      icon: Receipt,
      permission: "expenses.manage",
    },
    {
      to: "/dashboard/reports",
      label: "Profit & Reports",
      icon: BarChart3,
      permission: "reports.view",
    },
    {
      to: "/dashboard/marketing",
      label: "WhatsApp & Comms",
      icon: MessageCircle,
    },
    {
      to: "/dashboard/promos",
      label: "Promo Codes",
      icon: Tag,
      permission: "orders.view",
    },
    {
      to: "/dashboard/products",
      label: "Products",
      icon: Package,
      permission: "products.view",
    },
    {
      to: "/dashboard/inventory",
      label: "Inventory & Stock",
      icon: Boxes,
      permission: "products.view",
    },
    {
      to: "/dashboard/storefront",
      label: "Online Storefront",
      icon: Store,
      permission: "settings.manage",
    },
    {
      to: "/dashboard/employees",
      label: "Employees & Roles",
      icon: Users,
      permission: "employees.manage",
    },
    {
      to: "/dashboard/subscriptions",
      label: "Subscription & Billing",
      icon: Crown,
      permission: "subscriptions.manage",
    },
    {
      to: "/dashboard/settings",
      label: "Business Settings",
      icon: Settings,
      permission: "settings.manage",
    },
    {
      to: "/dashboard/support",
      label: "Help & Support",
      icon: LifeBuoy,
    },
    ...(user?.is_platform_admin
      ? [
          {
            to: "/admin",
            label: "Super Admin Console",
            icon: ShieldCheck,
            end: true,
            adminOnly: true,
          },
        ]
      : []),
  ];

  const visibleNav = navItems.filter((item) => {
    if (item.adminOnly) return Boolean(user?.is_platform_admin);
    if (item.permission) return can(item.permission);
    return true;
  });

  const handleLogout = async () => {
    await logout();
    navigate("/login");
  };

  const roleKey = user?.is_platform_admin
    ? "PLATFORM_ADMIN"
    : activeBusiness?.role || "OWNER";

  return (
    <div className="min-h-screen flex bg-[#F7F7FA] dark:bg-[#11111F] text-[#17172F] dark:text-[#F7F7FA]">
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-30 bg-slate-950/50 backdrop-blur-xs lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-40 w-68 bg-[#17172F] text-slate-100 flex flex-col transition-transform duration-200 lg:static lg:translate-x-0 ${
          sidebarOpen ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <div className="h-16 px-5 flex items-center justify-between border-b border-white/10">
          <div className="flex items-center gap-2.5">
            <img
              src="/orderflow-icon.png"
              alt="OrderFlow NG"
              className="h-9 w-9 rounded-xl bg-white p-0.5 object-contain"
            />
            <div>
              <span className="font-extrabold text-white tracking-tight text-base block leading-tight">
                OrderFlow NG
              </span>
              <span className="text-[11px] text-violet-300 font-medium">
                Sell smarter. Manage better.
              </span>
            </div>
          </div>
          <button
            type="button"
            className="lg:hidden p-1.5 text-slate-400 hover:text-white"
            onClick={() => setSidebarOpen(false)}
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Workspace Selector */}
        {activeBusiness && (
          <div className="px-4 py-3.5 border-b border-white/10 space-y-2">
            <div className="rounded-xl bg-white/5 border border-white/10 p-3">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-bold text-white truncate">{activeBusiness.name}</p>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-violet-500/20 text-violet-200">
                  {activeBusiness.currency}
                </span>
              </div>
              <p className="text-[11px] text-slate-400 truncate mt-0.5">
                /store/{activeBusiness.slug}
              </p>
            </div>

            {user && user.businesses.length > 1 && (
              <select
                value={activeBusiness.id}
                onChange={(e) => switchBusiness(e.target.value)}
                className="w-full rounded-lg bg-slate-900 border border-white/10 px-2.5 py-1.5 text-xs text-slate-200"
              >
                {user.businesses.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name} ({b.role})
                  </option>
                ))}
              </select>
            )}
          </div>
        )}

        <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
          {visibleNav.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                onClick={() => setSidebarOpen(false)}
                className={({ isActive }) =>
                  `flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-all ${
                    isActive
                      ? "bg-violet-600 text-white shadow-sm shadow-violet-950"
                      : "text-slate-300 hover:bg-white/5 hover:text-white"
                  }`
                }
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span>{item.label}</span>
              </NavLink>
            );
          })}
        </nav>

        <div className="p-4 border-t border-white/10 space-y-3">
          <div className="flex items-center gap-3 px-1">
            <div className="h-9 w-9 rounded-full bg-violet-600/30 border border-violet-400/30 text-violet-200 font-bold text-xs flex items-center justify-center">
              {(user?.full_name || user?.email || "OF").slice(0, 2).toUpperCase()}
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-xs font-bold text-white truncate">{user?.full_name}</p>
              <p className="text-[11px] text-violet-300 truncate">
                {ROLE_LABELS[roleKey] || roleKey}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleLogout}
            className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-xl text-xs font-semibold text-slate-300 hover:text-white hover:bg-rose-600/20 border border-white/10 transition cursor-pointer"
          >
            <LogOut className="h-3.5 w-3.5" />
            Sign Out
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="h-16 bg-white dark:bg-slate-900 border-b border-slate-200/80 dark:border-slate-800 px-4 lg:px-8 flex items-center justify-between sticky top-0 z-20">
          <div className="flex items-center gap-3">
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="lg:hidden"
              onClick={() => setSidebarOpen(true)}
            >
              <Menu className="h-5 w-5" />
            </Button>
            <div className="hidden sm:flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
              <Store className="h-4 w-4 text-[#6C4CF1]" />
              <Badge variant="default">{ROLE_LABELS[roleKey] || roleKey}</Badge>
            </div>
            {can("orders.view") && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const q = quickSearch.trim();
                  navigate(q ? `/dashboard/orders?search=${encodeURIComponent(q)}` : "/dashboard/orders");
                }}
                className="hidden md:flex items-center relative ml-3"
              >
                <Search className="h-3.5 w-3.5 text-slate-400 absolute left-3" />
                <input
                  type="text"
                  value={quickSearch}
                  onChange={(e) => setQuickSearch(e.target.value)}
                  placeholder="Jump to order # or buyer..."
                  className="h-9 w-60 rounded-xl border border-[#E6E4F2] dark:border-[#2A2A4D] bg-[#F7F7FA] dark:bg-[#11111F] pl-9 pr-3 text-xs focus:outline-none focus:ring-2 focus:ring-[#6C4CF1]/30"
                />
              </form>
            )}
          </div>

          <div className="flex items-center gap-2.5">
            {activeBusiness && (
              <a
                href={`/store/${activeBusiness.slug}`}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-violet-50 dark:bg-violet-950/60 text-violet-700 dark:text-violet-300 text-xs font-bold hover:opacity-90 transition"
              >
                Live Shop <ExternalLink className="h-3.5 w-3.5" />
              </a>
            )}
            <NotificationBell />
            <ThemeToggle />
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
