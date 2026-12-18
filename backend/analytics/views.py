import csv
import io
from datetime import timedelta
from decimal import Decimal
from django.contrib.auth import get_user_model
from django.db.models import Count, F, Sum
from django.db.models.functions import TruncDate
from django.http import HttpResponse
from django.utils import timezone
from reportlab.lib import colors
from reportlab.lib.pagesizes import letter
from reportlab.lib.units import inch
from reportlab.pdfgen import canvas
from rest_framework.response import Response
from rest_framework.views import APIView
from businesses.models import Business, PlatformReport
from customers.models import Customer
from orderflow.permissions import IsBusinessMember, IsPlatformAdmin, get_request_business
from orders.models import Order, OrderItem
from payments.models import Payment
from products.models import Product
from subscriptions.models import BusinessSubscription

User = get_user_model()


class SellerDashboardAnalyticsView(APIView):
    permission_classes = [IsBusinessMember]

    def get(self, request):
        business = get_request_business(request)
        if not business:
            return Response({"detail": "No active business."}, status=404)

        days = int(request.query_params.get("days", 30))
        since = timezone.now() - timedelta(days=days)

        orders = Order.objects.filter(business=business)
        non_cancelled = orders.exclude(status=Order.Status.CANCELLED)

        total_orders = orders.count()
        pending_orders = orders.filter(
            status__in=[Order.Status.PENDING, Order.Status.CONFIRMED, Order.Status.PROCESSING]
        ).count()
        completed_orders = orders.filter(
            status__in=[Order.Status.DELIVERED, Order.Status.COMPLETED]
        ).count()
        cancelled_orders = orders.filter(status=Order.Status.CANCELLED).count()

        total_revenue = (
            non_cancelled.aggregate(total=Sum("total_amount"))["total"] or Decimal("0.00")
        )
        total_collected = (
            non_cancelled.aggregate(total=Sum("amount_paid"))["total"] or Decimal("0.00")
        )
        outstanding_payments = max(total_revenue - total_collected, Decimal("0.00"))

        # Daily sales trend for Recharts
        sales_by_day_qs = (
            non_cancelled.filter(created_at__gte=since)
            .annotate(date=TruncDate("created_at"))
            .values("date")
            .annotate(revenue=Sum("total_amount"), orders=Count("id"))
            .order_by("date")
        )
        sales_trend = [
            {
                "date": row["date"].isoformat() if row["date"] else "",
                "revenue": float(row["revenue"] or 0),
                "orders": row["orders"],
            }
            for row in sales_by_day_qs
        ]

        # Channel breakdown
        channel_qs = (
            non_cancelled.values("channel")
            .annotate(orders=Count("id"), revenue=Sum("total_amount"))
            .order_by("-revenue")
        )
        channel_breakdown = [
            {
                "channel": row["channel"],
                "orders": row["orders"],
                "revenue": float(row["revenue"] or 0),
            }
            for row in channel_qs
        ]

        # Best-selling products
        top_products_qs = (
            OrderItem.objects.filter(order__business=business)
            .exclude(order__status=Order.Status.CANCELLED)
            .values("product_name")
            .annotate(units_sold=Sum("quantity"), revenue=Sum("line_total"))
            .order_by("-revenue")[:8]
        )
        best_selling_products = [
            {
                "product_name": row["product_name"],
                "units_sold": row["units_sold"],
                "revenue": float(row["revenue"] or 0),
            }
            for row in top_products_qs
        ]

        # Customer stats
        total_customers = Customer.objects.filter(business=business).count()
        repeat_customers = (
            Customer.objects.filter(business=business)
            .annotate(order_cnt=Count("orders"))
            .filter(order_cnt__gte=2)
            .count()
        )

        # Inventory alerts
        low_stock_products = Product.objects.filter(
            business=business,
            is_active=True,
            stock_quantity__lte=F("low_stock_threshold"),
        ).values("id", "name", "sku", "stock_quantity", "low_stock_threshold")[:10]

        recent_orders = (
            orders.select_related("customer")
            .order_by("-created_at")[:6]
        )
        recent_orders_list = [
            {
                "id": str(o.id),
                "order_number": o.order_number,
                "customer_name": o.customer.full_name,
                "channel": o.channel,
                "status": o.status,
                "payment_status": o.payment_status,
                "total_amount": float(o.total_amount),
                "created_at": o.created_at.isoformat(),
            }
            for o in recent_orders
        ]

        return Response(
            {
                "currency": business.currency,
                "kpis": {
                    "total_orders": total_orders,
                    "total_revenue": float(total_revenue),
                    "total_collected": float(total_collected),
                    "pending_orders": pending_orders,
                    "completed_orders": completed_orders,
                    "cancelled_orders": cancelled_orders,
                    "outstanding_payments": float(outstanding_payments),
                    "total_customers": total_customers,
                    "repeat_customers": repeat_customers,
                    "total_products": Product.objects.filter(business=business).count(),
                },
                "sales_trend": sales_trend,
                "channel_breakdown": channel_breakdown,
                "best_selling_products": best_selling_products,
                "low_stock_products": list(low_stock_products),
                "recent_orders": recent_orders_list,
            }
        )


class ExportReportCSVView(APIView):
    permission_classes = [IsBusinessMember]

    def get(self, request):
        business = get_request_business(request)
        if not business:
            return Response({"detail": "No active business."}, status=404)

        report_type = request.query_params.get("type", "sales")
        response = HttpResponse(content_type="text/csv")
        response["Content-Disposition"] = f'attachment; filename="orderflow-{report_type}-report.csv"'
        writer = csv.writer(response)

        if report_type == "inventory":
            writer.writerow(["SKU", "Product", "Category", "Base Price", "Effective Price", "Stock", "Low Stock Threshold", "Active"])
            for p in Product.objects.filter(business=business).select_related("category"):
                writer.writerow([
                    p.sku, p.name, p.category.name if p.category else "",
                    p.base_price, p.effective_price, p.stock_quantity,
                    p.low_stock_threshold, p.is_active,
                ])
        elif report_type == "customers":
            writer.writerow(["Full Name", "Phone", "Email", "Instagram", "Total Orders", "Total Spent"])
            for c in Customer.objects.filter(business=business):
                non_c = c.orders.exclude(status=Order.Status.CANCELLED)
                spent = non_c.aggregate(t=Sum("total_amount"))["t"] or Decimal("0.00")
                writer.writerow([c.full_name, c.phone, c.email, c.instagram_handle, non_c.count(), spent])
        else:
            writer.writerow(["Order #", "Date", "Customer", "Channel", "Status", "Payment Status", "Total", "Paid", "Balance Due"])
            for o in Order.objects.filter(business=business).select_related("customer"):
                writer.writerow([
                    o.order_number, o.created_at.strftime("%Y-%m-%d %H:%M"),
                    o.customer.full_name, o.channel, o.status, o.payment_status,
                    o.total_amount, o.amount_paid, o.balance_due,
                ])
        return response


class ExportReportPDFView(APIView):
    permission_classes = [IsBusinessMember]

    def get(self, request):
        business = get_request_business(request)
        if not business:
            return Response({"detail": "No active business."}, status=404)

        orders = Order.objects.filter(business=business).exclude(status=Order.Status.CANCELLED)
        total_revenue = orders.aggregate(t=Sum("total_amount"))["t"] or Decimal("0.00")
        total_paid = orders.aggregate(t=Sum("amount_paid"))["t"] or Decimal("0.00")
        outstanding = max(total_revenue - total_paid, Decimal("0.00"))

        buf = io.BytesIO()
        p = canvas.Canvas(buf, pagesize=letter)
        width, height = letter

        p.setFillColor(colors.HexColor("#5B21B6"))
        p.rect(0, height - 1.1 * inch, width, 1.1 * inch, fill=1, stroke=0)
        p.setFillColor(colors.white)
        p.setFont("Helvetica-Bold", 18)
        p.drawString(0.75 * inch, height - 0.6 * inch, f"{business.name} - Business Performance Report")
        p.setFont("Helvetica", 9)
        p.drawString(
            0.75 * inch,
            height - 0.85 * inch,
            f"Generated by OrderFlow on {timezone.now().strftime('%Y-%m-%d %H:%M UTC')}",
        )

        y = height - 1.55 * inch
        p.setFillColor(colors.HexColor("#111827"))
        p.setFont("Helvetica-Bold", 12)
        p.drawString(0.75 * inch, y, "Executive Summary")
        y -= 0.28 * inch
        p.setFont("Helvetica", 10)
        summary_lines = [
            f"Total Active Orders: {orders.count()}",
            f"Total Revenue: {business.currency} {total_revenue:.2f}",
            f"Payments Collected: {business.currency} {total_paid:.2f}",
            f"Outstanding Payments: {business.currency} {outstanding:.2f}",
            f"Total Customers: {Customer.objects.filter(business=business).count()}",
            f"Active Products: {Product.objects.filter(business=business, is_active=True).count()}",
        ]
        for line in summary_lines:
            p.drawString(0.85 * inch, y, line)
            y -= 0.22 * inch

        y -= 0.2 * inch
        p.setFont("Helvetica-Bold", 12)
        p.drawString(0.75 * inch, y, "Top Selling Products")
        y -= 0.26 * inch
        p.setFont("Helvetica", 10)
        top_items = (
            OrderItem.objects.filter(order__business=business)
            .exclude(order__status=Order.Status.CANCELLED)
            .values("product_name")
            .annotate(units=Sum("quantity"), rev=Sum("line_total"))
            .order_by("-rev")[:10]
        )
        for item in top_items:
            p.drawString(
                0.85 * inch,
                y,
                f"- {item['product_name']}: {item['units']} units | {business.currency} {item['rev']:.2f}",
            )
            y -= 0.22 * inch

        p.showPage()
        p.save()

        resp = HttpResponse(buf.getvalue(), content_type="application/pdf")
        resp["Content-Disposition"] = 'attachment; filename="orderflow-performance-report.pdf"'
        return resp


class PlatformAdminOverviewView(APIView):
    permission_classes = [IsPlatformAdmin]

    def get(self, request):
        total_businesses = Business.objects.count()
        active_businesses = Business.objects.filter(is_active=True, is_suspended=False).count()
        total_users = User.objects.count()
        total_orders = Order.objects.count()
        gmv = (
            Order.objects.exclude(status=Order.Status.CANCELLED).aggregate(
                t=Sum("total_amount")
            )["t"]
            or Decimal("0.00")
        )
        open_reports = PlatformReport.objects.filter(
            status__in=[PlatformReport.Status.OPEN, PlatformReport.Status.IN_REVIEW]
        ).count()
        active_subscriptions = BusinessSubscription.objects.filter(
            status__in=[BusinessSubscription.Status.ACTIVE, BusinessSubscription.Status.TRIAL]
        ).count()

        return Response(
            {
                "total_businesses": total_businesses,
                "active_businesses": active_businesses,
                "total_users": total_users,
                "total_orders": total_orders,
                "platform_gmv": float(gmv),
                "open_reports": open_reports,
                "active_subscriptions": active_subscriptions,
            }
        )
