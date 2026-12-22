from django.urls import path
from .views import (
    ExportReportCSVView,
    ExportReportPDFView,
    PlatformAdminOverviewView,
    ProductProfitabilityView,
    ProfitLossReportView,
    SellerDashboardAnalyticsView,
)

urlpatterns = [
    path("analytics/dashboard/", SellerDashboardAnalyticsView.as_view(), name="analytics-dashboard"),
    path("analytics/profit-loss/", ProfitLossReportView.as_view(), name="analytics-profit-loss"),
    path("analytics/product-profitability/", ProductProfitabilityView.as_view(), name="analytics-product-profitability"),
    path("analytics/export/csv/", ExportReportCSVView.as_view(), name="analytics-export-csv"),
    path("analytics/export/pdf/", ExportReportPDFView.as_view(), name="analytics-export-pdf"),
    path("admin/overview/", PlatformAdminOverviewView.as_view(), name="admin-overview"),
]
