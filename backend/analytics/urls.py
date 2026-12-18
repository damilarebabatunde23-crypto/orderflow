from django.urls import path
from .views import (
    ExportReportCSVView,
    ExportReportPDFView,
    PlatformAdminOverviewView,
    SellerDashboardAnalyticsView,
)

urlpatterns = [
    path("analytics/dashboard/", SellerDashboardAnalyticsView.as_view(), name="analytics-dashboard"),
    path("analytics/export/csv/", ExportReportCSVView.as_view(), name="analytics-export-csv"),
    path("analytics/export/pdf/", ExportReportPDFView.as_view(), name="analytics-export-pdf"),
    path("admin/overview/", PlatformAdminOverviewView.as_view(), name="admin-overview"),
]
