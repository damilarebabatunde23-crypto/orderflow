import React, { useState } from "react";
import { NavLink, Outlet, useNavigate } from "react-router-dom";
import {
  BarChart3,
  CreditCard,
  ExternalLink,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageSquare,
  Package,
  Settings,
  ShieldCheck,
  ShoppingBag,
  Store,
  Tag,
  Truck,
  Users,
  X,
} from "lucide-react";
import { useAuth } from "../context/AuthContext";

export function DashboardLayout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const primaryBusiness = user?.businesses?.[0];
  const isAdmin = user?.role === "PLATFORM_ADMIN";

  const sellerNav = [
    { to: "/dashboard", label: "Dashboard", icon: LayoutDashboard, end: true },
    { to: "/dashboard/orders", label: "Orders", icon: ShoppingBag },
    { to: "/dashboard/deliveries", label: "Deliveries", icon: Truck },
    { to: "/dashboard/products", label: "Products", icon: Package },
    { to: "/dashboard/promos", label: "Promo Codes", icon: Tag },
    { to: "/dashboard/customers", label: "Customers", icon: Users },
    { to: "/dashboard/payments", label: "Payments", icon: CreditCard },
    { to: "/dashboard/social", label: "Social & Storefront", icon: MessageSquare },
    { to: "/dashboard/reports", label: "Reports & Exports", icon: BarChart3 },
    { to: "/dashboard/settings", label: "Settings & Team", icon: Settings },
  ];

  const handleLogout = () => {
    logout();
    navigate("/login");
  };

  const navItems = isAdmin
    ? [
        { to: "/admin", label: "Platform Admin", icon: ShieldCheck, end: true },
        ...sellerNav,
      ]
    : sellerNav;

  return (
    <div className="min-h-screen bg-slate-50/70 flex">
      {/* Mobile overlay */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-30 bg-slate-900/40 backdrop-blur-xs lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Clean White Sidebar with Deep Purple Accents */}
      <aside
        className={`fixed inset-y-0 left-0 z-40 w-64 bg-white border-r border-slate-200/80 flex flex-col transition-transform duration-200 lg:static lg:translate-x-0 ${
          sidebarOpen ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <div className="h-16 px-5 flex items-center justify-between border-b border-slate-100">
          <div className="flex items-center gap-2.5">
            <img
              src="/orderflow-icon.png"
              alt="OrderFlow"
              className="h-9 w-9 rounded-xl object-contain shadow-xs"
            />
            <div>
              <span className="font-bold text-slate-900 tracking-tight text-base block leading-tight">
                OrderFlow
              </span>
              <span className="text-[11px] text-purple-700 font-medium">
                Social Commerce OS
              </span>
            </div>
          </div>
          <button
            className="lg:hidden p-1.5 text-slate-500 hover:text-slate-900"
            onClick={() => setSidebarOpen(false)}
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Active Business Pill */}
        {primaryBusiness && (
          <div className="px-4 py-3 border-b border-slate-100">
            <div className="rounded-xl bg-purple-50/80 border border-purple-100 p-3">
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-purple-900 truncate">
                    {primaryBusiness.name}
                  </p>
                  <p className="text-[11px] text-purple-600 truncate">
                    /store/{primaryBusiness.slug}
                  </p>
                </div>
                <a
                  href={`/store/${primaryBusiness.slug}`}
                  target="_blank"
                  rel="noreferrer"
                  title="Open Public Storefront"
                  className="p-1.5 rounded-lg bg-white text-purple-700 hover:bg-purple-700 hover:text-white transition shadow-xs border border-purple-100"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>
              </div>
            </div>
          </div>
        )}

        <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
          {navItems.map((item) => {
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
                      ? "bg-purple-700 text-white shadow-sm shadow-purple-200"
                      : "text-slate-600 hover:bg-purple-50 hover:text-purple-800"
                  }`
                }
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span>{item.label}</span>
              </NavLink>
            );
          })}
        </nav>

        <div className="p-4 border-t border-slate-100">
          <div className="flex items-center gap-3 mb-3 px-1">
            <div className="h-9 w-9 rounded-full bg-purple-100 text-purple-800 font-semibold text-sm flex items-center justify-center">
              {(user?.full_name || user?.email || "U").slice(0, 2).toUpperCase()}
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold text-slate-900 truncate">
                {user?.full_name}
              </p>
              <p className="text-xs text-slate-500 truncate">{user?.role?.replace(/_/g, " ")}</p>
            </div>
          </div>
          <button
            onClick={handleLogout}
            className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-xl text-sm font-medium text-slate-600 hover:text-rose-700 hover:bg-rose-50 border border-slate-200/80 transition"
          >
            <LogOut className="h-4 w-4" />
            Sign Out
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="h-16 bg-white border-b border-slate-200/80 px-4 lg:px-8 flex items-center justify-between sticky top-0 z-20">
          <button
            className="lg:hidden p-2 rounded-lg text-slate-600 hover:bg-slate-100"
            onClick={() => setSidebarOpen(true)}
          >
            <Menu className="h-5 w-5" />
          </button>

          <div className="hidden lg:flex items-center gap-2 text-sm text-slate-500">
            <Store className="h-4 w-4 text-purple-700" />
            <span>Multi-channel social commerce workspace</span>
          </div>

          <div className="flex items-center gap-3">
            {primaryBusiness && (
              <a
                href={`/store/${primaryBusiness.slug}`}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 rounded-lg bg-purple-50 text-purple-800 hover:bg-purple-100 border border-purple-200/70 transition"
              >
                <Store className="h-3.5 w-3.5" />
                View Live Storefront
              </a>
            )}
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1440px] w-full mx-auto">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
