import { useState } from "react";
import { Link, Outlet, useNavigate } from "react-router-dom";
import {
  ArrowLeftRight,
  LogOut,
  Menu,
  Search,
  ShieldCheck,
  X,
} from "lucide-react";
import { useAuth } from "@/app/AuthContext";
import { NotificationBell } from "@/features/notifications/NotificationBell";
import { ThemeToggle } from "@/components/shared/ThemeToggle";

export function AdminLayout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [drawerOpen, setDrawerOpen] = useState(false);

  const handleLogout = async () => {
    await logout();
    navigate("/login");
  };

  return (
    <div className="min-h-screen flex bg-[#0E0E1A] text-slate-100">
      {drawerOpen && (
        <div
          className="fixed inset-0 z-30 bg-black/60 lg:hidden"
          onClick={() => setDrawerOpen(false)}
        />
      )}

      {/* Sleek Dark Control Centre Sidebar (Matches Reference Design) */}
      <aside
        className={`fixed inset-y-0 left-0 z-40 w-64 bg-[#131324] border-r border-[#23233D] flex flex-col transition-transform duration-200 lg:static lg:translate-x-0 ${
          drawerOpen ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <div className="h-16 px-5 flex items-center justify-between border-b border-[#23233D]">
          <Link to="/admin" className="flex items-center gap-2.5">
            <img
              src="/orderflow-icon.png"
              alt="OrderFlow NG"
              className="h-8 w-8 rounded-lg bg-white p-0.5 object-contain"
            />
            <div className="leading-tight">
              <span className="font-extrabold text-white text-sm block tracking-tight">
                OrderFlow NG
              </span>
              <span className="text-[10px] text-[#8E75FF] font-semibold">
                Super Admin Console
              </span>
            </div>
          </Link>
          <button
            type="button"
            onClick={() => setDrawerOpen(false)}
            className="lg:hidden text-slate-400 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 px-3 py-5 space-y-6 overflow-y-auto text-xs">
          <div className="space-y-1">
            <p className="px-3 text-[10px] uppercase tracking-wider font-bold text-slate-500 mb-2">
              Control Centre
            </p>
            <Link
              to="/admin"
              onClick={() => setDrawerOpen(false)}
              className="flex items-center gap-2.5 px-3 py-2.5 rounded-xl bg-[#1E1E36] text-white font-semibold border border-[#2E2E52]"
            >
              <ShieldCheck className="h-4 w-4 text-[#6C4CF1]" />
              Finance &amp; Governance
            </Link>
            <Link
              to="/dashboard"
              className="flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-slate-400 hover:text-white hover:bg-white/5 transition"
            >
              <ArrowLeftRight className="h-4 w-4" />
              Switch to Vendor View
            </Link>
          </div>

          <div className="rounded-2xl bg-gradient-to-br from-[#6C4CF1]/20 to-[#1A1A32] border border-[#6C4CF1]/30 p-4 space-y-1.5">
            <p className="font-bold text-white text-xs">Platform Owner Access</p>
            <p className="text-[11px] text-slate-300 leading-relaxed">
              Every administrative mutation is logged immutably in <span className="font-mono text-violet-300">AuditLog</span>.
            </p>
          </div>
        </div>

        <div className="p-4 border-t border-[#23233D] space-y-3">
          <div className="flex items-center gap-2.5">
            <div className="h-8 w-8 rounded-full bg-[#6C4CF1]/30 text-violet-200 font-bold text-xs flex items-center justify-center border border-[#6C4CF1]/40">
              {(user?.full_name || "SA").slice(0, 2).toUpperCase()}
            </div>
            <div className="min-w-0">
              <p className="text-xs font-bold text-white truncate">{user?.full_name}</p>
              <p className="text-[10px] text-slate-400 truncate">{user?.email}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleLogout}
            className="w-full flex items-center justify-center gap-2 py-2 rounded-xl text-xs font-semibold text-slate-300 hover:text-white hover:bg-rose-600/20 border border-[#282847] transition cursor-pointer"
          >
            <LogOut className="h-3.5 w-3.5" />
            Sign Out
          </button>
        </div>
      </aside>

      {/* Main Control Area */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="h-16 bg-[#131324]/90 backdrop-blur-md border-b border-[#23233D] px-4 lg:px-8 flex items-center justify-between sticky top-0 z-20 gap-4">
          <div className="flex items-center gap-3 flex-1">
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              className="lg:hidden p-1.5 text-slate-400 hover:text-white"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="hidden sm:flex items-center relative w-72">
              <Search className="h-3.5 w-3.5 text-slate-500 absolute left-3" />
              <input
                type="text"
                readOnly
                placeholder="OrderFlow NG Platform Control..."
                className="h-9 w-full rounded-xl bg-[#0E0E1A] border border-[#24243E] pl-9 pr-3 text-xs text-slate-300 placeholder:text-slate-500"
              />
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <span className="hidden md:inline-block text-[11px] font-semibold text-slate-400">
              Admin &rsaquo; <span className="text-white">Finance &amp; Subscriptions</span>
            </span>
            <NotificationBell />
            <ThemeToggle />
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1440px] w-full mx-auto">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
