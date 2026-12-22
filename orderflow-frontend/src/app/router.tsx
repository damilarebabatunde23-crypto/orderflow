import React from "react";
import { BrowserRouter, Navigate, Route, Routes, useLocation } from "react-router-dom";
import { useAuth } from "./AuthContext";
import { DashboardLayout } from "@/layouts/DashboardLayout";
import { AdminLayout } from "@/layouts/AdminLayout";
import { LoginPage } from "@/features/auth/pages/LoginPage";
import { RegisterPage } from "@/features/auth/pages/RegisterPage";
import { ForgotPasswordPage } from "@/features/auth/pages/ForgotPasswordPage";
import { ResetPasswordPage } from "@/features/auth/pages/ResetPasswordPage";
import { VerifyEmailPage } from "@/features/auth/pages/VerifyEmailPage";
import { LandingPage } from "@/features/marketing/pages/LandingPage";
import { OnboardingWizardPage } from "@/features/onboarding/pages/OnboardingWizardPage";
import { FoundationWorkspacePage } from "@/features/dashboard/pages/FoundationWorkspacePage";
import { ProductsPage } from "@/features/products/pages/ProductsPage";
import { InventoryPage } from "@/features/inventory/pages/InventoryPage";
import { OrdersPage } from "@/features/orders/pages/OrdersPage";
import { PromoCodesPage } from "@/features/orders/pages/PromoCodesPage";
import { CustomersPage } from "@/features/customers/pages/CustomersPage";
import { PaymentsPage } from "@/features/payments/pages/PaymentsPage";
import { DeliveriesPage } from "@/features/deliveries/pages/DeliveriesPage";
import { ExpensesPage } from "@/features/expenses/pages/ExpensesPage";
import { ReportsPage } from "@/features/reports/pages/ReportsPage";
import { MarketingPage } from "@/features/marketing/pages/MarketingPage";
import { SubscriptionsPage } from "@/features/subscriptions/pages/SubscriptionsPage";
import { SupportPage } from "@/features/support/pages/SupportPage";
import { PublicStorefrontPage } from "@/features/storefront/pages/PublicStorefrontPage";
import { PublicOrderTrackingPage } from "@/features/storefront/pages/PublicOrderTrackingPage";
import { StorefrontSettingsPage } from "@/features/storefront/pages/StorefrontSettingsPage";
import { BusinessSettingsPage } from "@/features/settings/pages/BusinessSettingsPage";
import { EmployeesPage } from "@/features/employees/pages/EmployeesPage";
import { SuperAdminFoundationPage } from "@/features/admin/pages/SuperAdminFoundationPage";
import type { PermissionCode } from "@/types/api";

function ProtectedRoute({
  children,
  adminOnly = false,
  permission,
  skipOnboardingCheck = false,
}: {
  children: React.ReactNode;
  adminOnly?: boolean;
  permission?: PermissionCode;
  skipOnboardingCheck?: boolean;
}) {
  const { user, activeBusiness, loading, can } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center text-sm text-slate-500">
        Loading OrderFlow NG...
      </div>
    );
  }
  if (!user) return <Navigate to="/login" replace />;
  if (adminOnly && !user.is_platform_admin) {
    return <Navigate to="/dashboard" replace />;
  }

  // Guide newly registered Business Owners through onboarding wizard first
  if (
    !skipOnboardingCheck &&
    !user.is_platform_admin &&
    activeBusiness &&
    activeBusiness.role === "OWNER" &&
    !activeBusiness.onboarding_completed &&
    location.pathname !== "/onboarding"
  ) {
    return <Navigate to="/onboarding" replace />;
  }

  if (permission && !can(permission)) {
    return <Navigate to="/dashboard" replace />;
  }
  return <>{children}</>;
}

export function AppRouter() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<LandingPage />} />
        <Route path="/login" element={<LoginPage />} />
        <Route path="/register" element={<RegisterPage />} />
        <Route path="/forgot-password" element={<ForgotPasswordPage />} />
        <Route path="/reset-password" element={<ResetPasswordPage />} />
        <Route path="/verify-email" element={<VerifyEmailPage />} />

        {/* Public Storefront & Guest Order Tracking (No Registration Required) */}
        <Route path="/store/:slug" element={<PublicStorefrontPage />} />
        <Route path="/store/:slug/product/:productSlug" element={<PublicStorefrontPage />} />
        <Route path="/track" element={<PublicOrderTrackingPage />} />
        <Route path="/track/:orderNumber" element={<PublicOrderTrackingPage />} />

        <Route
          path="/onboarding"
          element={
            <ProtectedRoute skipOnboardingCheck>
              <OnboardingWizardPage />
            </ProtectedRoute>
          }
        />

        <Route
          path="/dashboard"
          element={
            <ProtectedRoute>
              <DashboardLayout />
            </ProtectedRoute>
          }
        >
          <Route index element={<FoundationWorkspacePage />} />
          <Route
            path="orders"
            element={
              <ProtectedRoute permission="orders.view">
                <OrdersPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="promos"
            element={
              <ProtectedRoute permission="orders.view">
                <PromoCodesPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="customers"
            element={
              <ProtectedRoute permission="customers.view">
                <CustomersPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="payments"
            element={
              <ProtectedRoute permission="payments.view">
                <PaymentsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="deliveries"
            element={
              <ProtectedRoute permission="deliveries.view">
                <DeliveriesPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="expenses"
            element={
              <ProtectedRoute permission="expenses.manage">
                <ExpensesPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="reports"
            element={
              <ProtectedRoute permission="reports.view">
                <ReportsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="marketing"
            element={
              <ProtectedRoute>
                <MarketingPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="subscriptions"
            element={
              <ProtectedRoute permission="subscriptions.manage">
                <SubscriptionsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="support"
            element={
              <ProtectedRoute>
                <SupportPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="products"
            element={
              <ProtectedRoute permission="products.view">
                <ProductsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="inventory"
            element={
              <ProtectedRoute permission="products.view">
                <InventoryPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="storefront"
            element={
              <ProtectedRoute permission="settings.manage">
                <StorefrontSettingsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="employees"
            element={
              <ProtectedRoute permission="employees.manage">
                <EmployeesPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="settings"
            element={
              <ProtectedRoute permission="settings.manage">
                <BusinessSettingsPage />
              </ProtectedRoute>
            }
          />
        </Route>

        <Route
          path="/admin"
          element={
            <ProtectedRoute adminOnly skipOnboardingCheck>
              <AdminLayout />
            </ProtectedRoute>
          }
        >
          <Route index element={<SuperAdminFoundationPage />} />
        </Route>

        <Route path="*" element={<Navigate to="/dashboard" replace />} />
      </Routes>
    </BrowserRouter>
  );
}
