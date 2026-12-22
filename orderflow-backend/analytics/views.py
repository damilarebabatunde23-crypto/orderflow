import csv
import io
from datetime import date, datetime, time, timedelta
from decimal import Decimal
from django.contrib.auth import get_user_model
from django.db.models import Count, F, Sum
from django.db.models.functions import TruncDate
from django.http import HttpResponse
from django.utils import timezone
from django.utils.dateparse import parse_date
from reportlab.lib import colors
from reportlab.lib.pagesizes import letter
from reportlab.lib.units import inch
from reportlab.pdfgen import canvas
from rest_framework.response import Response
from rest_framework.views import APIView
from businesses.models import Business, PlatformReport
from core.permissions import IsBusinessMember, IsPlatformAdmin, get_request_business
from customers.models import Customer
from deliveries.models import Delivery
from expenses.models import Expense
from orders.models import Order, OrderItem
from payments.models import Payment, Refund
from products.models import Product
from subscriptions.models import BusinessSubscription, SubscriptionInvoice
from support.models import SupportTicket

User = get_user_model()

NON_REVENUE_STATUSES = (
    Order.Status.CANCELLED,
    Order.Status.RETURNED,
    Order.Status.REFUNDED,
)


def resolve_date_range(request) -> tuple[date, date, str]:
    """Resolves Section 6 date filters: today, 7d, 30d, this_month, last_month, custom."""
    today = timezone.localdate()
    preset = (request.query_params.get("range") or "").strip().lower()

    if preset == "today":
        return today, today, "today"
    if preset == "yesterday":
        yest = today - timedelta(days=1)
        return yest, yest, "yesterday"
    if preset == "7d":
        return today - timedelta(days=6), today, "7d"
    if preset == "30d":
        return today - timedelta(days=29), today, "30d"
    if preset == "this_month":
        return today.replace(day=1), today, "this_month"
    if preset == "last_month":
        first_this = today.replace(day=1)
        last_prev = first_this - timedelta(days=1)
        return last_prev.replace(day=1), last_prev, "last_month"
    if preset == "custom":
        d_from = parse_date(request.query_params.get("date_from") or "")
        d_to = parse_date(request.query_params.get("date_to") or "")
        if d_from and d_to and d_from <= d_to:
            return d_from, d_to, "custom"

    # Legacy ?days=N fallback
    try:
        days = max(1, min(int(request.query_params.get("days", 30)), 366))
    except (ValueError, TypeError):
        days = 30
    return today - timedelta(days=days - 1), today, f"{days}d"


def _dt_bounds(start_date: date, end_date: date):
    tz = timezone.get_current_timezone()
    start_dt = timezone.make_aware(datetime.combine(start_date, time.min), tz)
    end_dt = timezone.make_aware(datetime.combine(end_date, time.max), tz)
    return start_dt, end_dt


def compute_profit_loss_report(business: Business, start_date: date, end_date: date) -> dict:
    """
    Accurate financial P&L separating billed revenue, verified cash received,
    unpaid receivables, COGS, operating expenses, and net operating profit.
    """
    start_dt, end_dt = _dt_bounds(start_date, end_date)

    range_orders = Order.objects.filter(
        business=business, created_at__range=(start_dt, end_dt)
    )
    active_range_orders = range_orders.exclude(status__in=NON_REVENUE_STATUSES)

    gross_sales = Decimal("0.00")
    discounts_total = Decimal("0.00")
    product_sales = Decimal("0.00")
    order_delivery_revenue = Decimal("0.00")
    order_tax_total = Decimal("0.00")
    total_billed_revenue = Decimal("0.00")
    outstanding_receivables = Decimal("0.00")

    for ord_obj in active_range_orders:
        sub = ord_obj.subtotal or Decimal("0.00")
        disc = ord_obj.discount_total or Decimal("0.00")
        gross_sales += sub
        discounts_total += disc
        net_product = max(sub - disc, Decimal("0.00"))
        product_sales += net_product
        order_delivery_revenue += ord_obj.delivery_fee or Decimal("0.00")
        order_tax_total += ord_obj.tax_amount or Decimal("0.00")
        total_billed_revenue += ord_obj.total_amount or Decimal("0.00")
        outstanding_receivables += ord_obj.balance_due

    # Cost of Goods Sold (COGS) from snapshotted OrderItem.unit_cost
    items_qs = OrderItem.objects.filter(
        order__business=business, order__created_at__range=(start_dt, end_dt)
    ).exclude(order__status__in=NON_REVENUE_STATUSES)

    cogs = Decimal("0.00")
    for item in items_qs:
        cogs += (item.unit_cost or Decimal("0.00")) * item.quantity

    gross_profit = (product_sales - cogs).quantize(Decimal("0.01"))
    gross_margin_pct = (
        ((gross_profit / product_sales) * Decimal("100")).quantize(Decimal("0.1"))
        if product_sales > Decimal("0.00")
        else Decimal("0.0")
    )

    # Cash Received (Verified Payments minus Processed Refunds in date range)
    verified_payments = Payment.objects.filter(
        business=business,
        paid_at__range=(start_dt, end_dt),
        status__in=[Payment.Status.COMPLETED, Payment.Status.REFUNDED],
    )
    gross_cash_in = verified_payments.aggregate(t=Sum("amount"))["t"] or Decimal("0.00")
    payment_gateway_fees = (
        verified_payments.aggregate(t=Sum("gateway_fee"))["t"] or Decimal("0.00")
    )
    refunds_in_range = (
        Refund.objects.filter(
            business=business,
            refunded_at__range=(start_dt, end_dt),
            status=Refund.Status.PROCESSED,
        ).aggregate(t=Sum("amount"))["t"]
        or Decimal("0.00")
    )
    cash_received = max(gross_cash_in - refunds_in_range, Decimal("0.00")).quantize(
        Decimal("0.01")
    )

    # Recorded Business Expenses in date range
    exp_qs = Expense.objects.filter(
        business=business, expense_date__gte=start_date, expense_date__lte=end_date
    )

    def _sum_exp(*types):
        return (
            exp_qs.filter(expense_type__in=types).aggregate(t=Sum("amount"))["t"]
            or Decimal("0.00")
        )

    manual_delivery_exp = _sum_exp(Expense.ExpenseType.DELIVERY)
    rider_payout_costs = (
        Delivery.objects.filter(
            business=business, created_at__range=(start_dt, end_dt)
        )
        .exclude(status=Delivery.Status.CANCELLED)
        .aggregate(t=Sum("rider_payout_cost"))["t"]
        or Decimal("0.00")
    )
    delivery_expenses = (manual_delivery_exp + rider_payout_costs).quantize(Decimal("0.01"))
    packaging_costs = _sum_exp(Expense.ExpenseType.PACKAGING).quantize(Decimal("0.01"))
    manual_gateway_fees = _sum_exp(Expense.ExpenseType.GATEWAY_FEE)
    gateway_fees = (manual_gateway_fees + payment_gateway_fees).quantize(Decimal("0.01"))
    advertising_expenses = _sum_exp(Expense.ExpenseType.ADVERTISING).quantize(Decimal("0.01"))
    other_expenses = _sum_exp(
        Expense.ExpenseType.RENT_UTILITIES,
        Expense.ExpenseType.SALARIES,
        Expense.ExpenseType.OTHER,
    ).quantize(Decimal("0.01"))

    total_expenses = (
        delivery_expenses
        + packaging_costs
        + gateway_fees
        + advertising_expenses
        + other_expenses
    ).quantize(Decimal("0.01"))

    net_operating_profit = (gross_profit - total_expenses).quantize(Decimal("0.01"))
    net_margin_pct = (
        ((net_operating_profit / product_sales) * Decimal("100")).quantize(Decimal("0.1"))
        if product_sales > Decimal("0.00")
        else Decimal("0.0")
    )

    net_sales = max(gross_sales - discounts_total - refunds_in_range, Decimal("0.00")).quantize(
        Decimal("0.01")
    )

    return {
        "currency": business.currency,
        "date_from": start_date.isoformat(),
        "date_to": end_date.isoformat(),
        "gross_sales": float(gross_sales.quantize(Decimal("0.01"))),
        "discounts_total": float(discounts_total.quantize(Decimal("0.01"))),
        "net_sales": float(net_sales),
        "product_sales": float(product_sales.quantize(Decimal("0.01"))),
        "delivery_revenue": float(order_delivery_revenue.quantize(Decimal("0.01"))),
        "tax_collected": float(order_tax_total.quantize(Decimal("0.01"))),
        "total_billed_revenue": float(total_billed_revenue.quantize(Decimal("0.01"))),
        "cash_received": float(cash_received),
        "refunds_total": float(refunds_in_range.quantize(Decimal("0.01"))),
        "unpaid_receivables": float(outstanding_receivables.quantize(Decimal("0.01"))),
        "cogs": float(cogs.quantize(Decimal("0.01"))),
        "gross_profit": float(gross_profit),
        "gross_margin_pct": float(gross_margin_pct),
        "expenses": {
            "delivery_expenses": float(delivery_expenses),
            "rider_payout_costs": float(rider_payout_costs.quantize(Decimal("0.01"))),
            "packaging_costs": float(packaging_costs),
            "gateway_fees": float(gateway_fees),
            "advertising_expenses": float(advertising_expenses),
            "other_expenses": float(other_expenses),
            "total_expenses": float(total_expenses),
        },
        "net_operating_profit": float(net_operating_profit),
        "net_margin_pct": float(net_margin_pct),
    }


class SellerDashboardAnalyticsView(APIView):
    permission_classes = [IsBusinessMember]

    def get(self, request):
        business = get_request_business(request)
        if not business:
            return Response({"detail": "No active business."}, status=404)

        start_date, end_date, preset = resolve_date_range(request)
        start_dt, end_dt = _dt_bounds(start_date, end_date)
        today = timezone.localdate()
        today_start, today_end = _dt_bounds(today, today)

        orders_in_range = Order.objects.filter(
            business=business, created_at__range=(start_dt, end_dt)
        )
        non_cancelled = orders_in_range.exclude(status__in=NON_REVENUE_STATUSES)

        today_sales = (
            Order.objects.filter(business=business, created_at__range=(today_start, today_end))
            .exclude(status__in=NON_REVENUE_STATUSES)
            .aggregate(t=Sum("total_amount"))["t"]
            or Decimal("0.00")
        )

        total_orders = orders_in_range.count()
        pending_orders = orders_in_range.filter(
            status__in=[
                Order.Status.NEW_ORDER,
                Order.Status.AWAITING_CONFIRMATION,
                Order.Status.PENDING,
                Order.Status.CONFIRMED,
                Order.Status.PROCESSING,
                Order.Status.READY_FOR_DISPATCH,
                Order.Status.ON_HOLD,
            ]
        ).count()
        completed_orders = orders_in_range.filter(
            status__in=[Order.Status.DELIVERED, Order.Status.COMPLETED]
        ).count()
        cancelled_orders = orders_in_range.filter(status=Order.Status.CANCELLED).count()

        pnl = compute_profit_loss_report(business, start_date, end_date)

        # Daily sales trend for Recharts
        sales_by_day_qs = (
            non_cancelled.annotate(date=TruncDate("created_at"))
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
            OrderItem.objects.filter(order__business=business, order__created_at__range=(start_dt, end_dt))
            .exclude(order__status__in=NON_REVENUE_STATUSES)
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

        # Delivery statistics
        deliveries_qs = Delivery.objects.filter(
            business=business, created_at__range=(start_dt, end_dt)
        )
        delivery_stats = {
            "total": deliveries_qs.count(),
            "pending": deliveries_qs.filter(
                status__in=[Delivery.Status.PENDING_ASSIGNMENT, Delivery.Status.ASSIGNED]
            ).count(),
            "in_transit": deliveries_qs.filter(
                status__in=[Delivery.Status.PICKED_UP, Delivery.Status.IN_TRANSIT]
            ).count(),
            "delivered": deliveries_qs.filter(status=Delivery.Status.DELIVERED).count(),
            "failed": deliveries_qs.filter(status=Delivery.Status.FAILED).count(),
        }

        # Customer stats & recent customers
        total_customers = Customer.objects.filter(business=business).count()
        repeat_customers = (
            Customer.objects.filter(business=business)
            .annotate(order_cnt=Count("orders"))
            .filter(order_cnt__gte=2)
            .count()
        )
        recent_customers_list = [
            {
                "id": str(c.id),
                "full_name": c.full_name,
                "phone": c.phone,
                "segment": c.segment,
                "city": c.city,
                "state": c.state,
                "created_at": c.created_at.isoformat(),
            }
            for c in Customer.objects.filter(business=business).order_by("-created_at")[:6]
        ]

        # Inventory alerts
        low_stock_products = Product.objects.filter(
            business=business,
            is_active=True,
            stock_quantity__lte=F("low_stock_threshold"),
        ).values("id", "name", "sku", "stock_quantity", "low_stock_threshold")[:10]

        recent_orders = (
            Order.objects.filter(business=business)
            .select_related("customer")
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

        expense_breakdown = [
            {"category": "Delivery & Riders", "amount": pnl["expenses"]["delivery_expenses"]},
            {"category": "Packaging", "amount": pnl["expenses"]["packaging_costs"]},
            {"category": "Gateway Fees", "amount": pnl["expenses"]["gateway_fees"]},
            {"category": "Advertising", "amount": pnl["expenses"]["advertising_expenses"]},
            {"category": "Other / Rent / Salaries", "amount": pnl["expenses"]["other_expenses"]},
        ]

        return Response(
            {
                "currency": business.currency,
                "date_range": {
                    "preset": preset,
                    "date_from": start_date.isoformat(),
                    "date_to": end_date.isoformat(),
                },
                "kpis": {
                    "today_sales": float(today_sales),
                    "total_orders": total_orders,
                    "total_revenue": pnl["total_billed_revenue"],
                    "total_collected": pnl["cash_received"],
                    "pending_orders": pending_orders,
                    "completed_orders": completed_orders,
                    "cancelled_orders": cancelled_orders,
                    "outstanding_payments": pnl["unpaid_receivables"],
                    "total_expenses": pnl["expenses"]["total_expenses"],
                    "gross_profit": pnl["gross_profit"],
                    "net_profit": pnl["net_operating_profit"],
                    "total_customers": total_customers,
                    "repeat_customers": repeat_customers,
                    "total_products": Product.objects.filter(business=business).count(),
                },
                "profit_summary": pnl,
                "expense_breakdown": expense_breakdown,
                "delivery_stats": delivery_stats,
                "sales_trend": sales_trend,
                "channel_breakdown": channel_breakdown,
                "best_selling_products": best_selling_products,
                "low_stock_products": list(low_stock_products),
                "recent_orders": recent_orders_list,
                "recent_customers": recent_customers_list,
            }
        )


class ProfitLossReportView(APIView):
    permission_classes = [IsBusinessMember]

    def get(self, request):
        business = get_request_business(request)
        if not business:
            return Response({"detail": "No active business."}, status=404)
        start_date, end_date, preset = resolve_date_range(request)
        report = compute_profit_loss_report(business, start_date, end_date)
        report["preset"] = preset
        return Response(report)


class ExportReportCSVView(APIView):
    permission_classes = [IsBusinessMember]

    def get(self, request):
        business = get_request_business(request)
        if not business:
            return Response({"detail": "No active business."}, status=404)

        start_date, end_date, _ = resolve_date_range(request)
        start_dt, end_dt = _dt_bounds(start_date, end_date)
        report_type = (request.query_params.get("type") or "sales").strip().lower()

        response = HttpResponse(content_type="text/csv")
        response["Content-Disposition"] = (
            f'attachment; filename="orderflow-{report_type}-{start_date}-to-{end_date}.csv"'
        )
        writer = csv.writer(response)

        if report_type == "inventory":
            writer.writerow(
                ["SKU", "Product", "Category", "Cost Price", "Base Price", "Effective Price", "Stock", "Low Stock Threshold", "Active"]
            )
            for p in Product.objects.filter(business=business).select_related("category"):
                writer.writerow([
                    p.sku, p.name, p.category.name if p.category else "",
                    p.cost_price, p.base_price, p.effective_price, p.stock_quantity,
                    p.low_stock_threshold, p.is_active,
                ])
        elif report_type == "customers":
            writer.writerow(
                ["Full Name", "Phone", "Email", "State", "City", "Segment", "Total Orders", "Total Spent"]
            )
            for c in Customer.objects.filter(business=business):
                non_c = c.orders.exclude(status__in=NON_REVENUE_STATUSES)
                spent = non_c.aggregate(t=Sum("total_amount"))["t"] or Decimal("0.00")
                writer.writerow([
                    c.full_name, c.phone, c.email, c.state, c.city, c.segment, non_c.count(), spent
                ])
        elif report_type == "expenses":
            writer.writerow(["Date", "Title", "Type", "Category", "Vendor", "Method", "Reference", "Amount"])
            for e in Expense.objects.filter(
                business=business, expense_date__gte=start_date, expense_date__lte=end_date
            ).select_related("category"):
                writer.writerow([
                    e.expense_date.isoformat(), e.title, e.expense_type,
                    e.category.name if e.category else "", e.vendor_name,
                    e.payment_method, e.reference, e.amount,
                ])
        elif report_type == "product_profitability":
            writer.writerow(
                ["Product", "Units Sold", f"Revenue ({business.currency})", f"COGS ({business.currency})", f"Gross Profit ({business.currency})", "Margin (%)"]
            )
            for row in compute_product_profitability(business, start_date, end_date):
                writer.writerow([
                    row["product_name"], row["units_sold"], row["revenue"],
                    row["cogs"], row["gross_profit"], row["margin_pct"],
                ])
        elif report_type == "profit_loss":
            pnl = compute_profit_loss_report(business, start_date, end_date)
            writer.writerow(["Metric", f"Amount ({business.currency})"])
            writer.writerow(["Date Range", f"{start_date} to {end_date}"])
            writer.writerow(["Product Sales (Net of Discounts)", pnl["product_sales"]])
            writer.writerow(["Delivery Revenue Billed", pnl["delivery_revenue"]])
            writer.writerow(["Total Billed Revenue", pnl["total_billed_revenue"]])
            writer.writerow(["Cash Received (Verified Payments - Refunds)", pnl["cash_received"]])
            writer.writerow(["Unpaid Receivables", pnl["unpaid_receivables"]])
            writer.writerow(["Cost of Goods Sold (COGS)", pnl["cogs"]])
            writer.writerow(["Gross Profit", pnl["gross_profit"]])
            writer.writerow(["Delivery & Rider Expenses", pnl["expenses"]["delivery_expenses"]])
            writer.writerow(["Packaging Costs", pnl["expenses"]["packaging_costs"]])
            writer.writerow(["Payment Gateway Fees", pnl["expenses"]["gateway_fees"]])
            writer.writerow(["Advertising Expenses", pnl["expenses"]["advertising_expenses"]])
            writer.writerow(["Other Operating Expenses", pnl["expenses"]["other_expenses"]])
            writer.writerow(["Total Operating Expenses", pnl["expenses"]["total_expenses"]])
            writer.writerow(["Net Operating Profit", pnl["net_operating_profit"]])
        else:
            writer.writerow(
                ["Order #", "Date", "Customer", "Channel", "Status", "Payment Status", "Total", "Paid", "Balance Due"]
            )
            for o in Order.objects.filter(
                business=business, created_at__range=(start_dt, end_dt)
            ).select_related("customer"):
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

        start_date, end_date, _ = resolve_date_range(request)
        start_dt, end_dt = _dt_bounds(start_date, end_date)
        pnl = compute_profit_loss_report(business, start_date, end_date)
        cur = business.currency

        buf = io.BytesIO()
        p = canvas.Canvas(buf, pagesize=letter)
        width, height = letter

        # Deep Navy & Purple header
        p.setFillColor(colors.HexColor("#0B132B"))
        p.rect(0, height - 1.15 * inch, width, 1.15 * inch, fill=1, stroke=0)
        p.setFillColor(colors.white)
        p.setFont("Helvetica-Bold", 18)
        p.drawString(0.75 * inch, height - 0.58 * inch, f"{business.name} — Profit & Loss Report")
        p.setFont("Helvetica", 9)
        p.drawString(
            0.75 * inch,
            height - 0.85 * inch,
            f"Period: {start_date} to {end_date}   |   Generated by OrderFlow NG",
        )

        y = height - 1.55 * inch
        p.setFillColor(colors.HexColor("#111827"))
        p.setFont("Helvetica-Bold", 12)
        p.drawString(0.75 * inch, y, "Financial Performance Summary")
        y -= 0.28 * inch
        p.setFont("Helvetica", 10)
        lines = [
            ("Product Sales (Net of Discounts)", f"{cur} {pnl['product_sales']:,.2f}"),
            ("Cost of Goods Sold (COGS)", f"-{cur} {pnl['cogs']:,.2f}"),
            ("Gross Profit", f"{cur} {pnl['gross_profit']:,.2f} ({pnl['gross_margin_pct']}%)"),
            ("Delivery & Rider Expenses", f"-{cur} {pnl['expenses']['delivery_expenses']:,.2f}"),
            ("Packaging Costs", f"-{cur} {pnl['expenses']['packaging_costs']:,.2f}"),
            ("Payment Gateway Fees", f"-{cur} {pnl['expenses']['gateway_fees']:,.2f}"),
            ("Advertising & Influencer Costs", f"-{cur} {pnl['expenses']['advertising_expenses']:,.2f}"),
            ("Other Operating Expenses", f"-{cur} {pnl['expenses']['other_expenses']:,.2f}"),
            ("Total Operating Expenses", f"-{cur} {pnl['expenses']['total_expenses']:,.2f}"),
            ("Net Operating Profit", f"{cur} {pnl['net_operating_profit']:,.2f} ({pnl['net_margin_pct']}%)"),
            ("Cash Received (Verified Payments - Refunds)", f"{cur} {pnl['cash_received']:,.2f}"),
            ("Unpaid Customer Receivables", f"{cur} {pnl['unpaid_receivables']:,.2f}"),
        ]
        for lbl, val in lines:
            bold = lbl in ("Gross Profit", "Total Operating Expenses", "Net Operating Profit")
            p.setFont("Helvetica-Bold" if bold else "Helvetica", 10)
            p.drawString(0.85 * inch, y, lbl)
            p.drawRightString(width - 0.85 * inch, y, val)
            y -= 0.23 * inch

        y -= 0.22 * inch
        p.setFont("Helvetica-Bold", 12)
        p.drawString(0.75 * inch, y, "Top Selling Products")
        y -= 0.26 * inch
        p.setFont("Helvetica", 10)
        top_items = (
            OrderItem.objects.filter(order__business=business, order__created_at__range=(start_dt, end_dt))
            .exclude(order__status__in=NON_REVENUE_STATUSES)
            .values("product_name")
            .annotate(units=Sum("quantity"), rev=Sum("line_total"))
            .order_by("-rev")[:8]
        )
        for item in top_items:
            p.drawString(
                0.85 * inch,
                y,
                f"- {item['product_name']}: {item['units']} units  |  {cur} {float(item['rev']):,.2f}",
            )
            y -= 0.22 * inch

        p.showPage()
        p.save()

        resp = HttpResponse(buf.getvalue(), content_type="application/pdf")
        resp["Content-Disposition"] = (
            f'attachment; filename="orderflow-profit-loss-{start_date}-to-{end_date}.pdf"'
        )
        return resp


def compute_product_profitability(business: Business, start_date: date, end_date: date) -> list[dict]:
    start_dt, end_dt = _dt_bounds(start_date, end_date)
    items = (
        OrderItem.objects.filter(
            order__business=business, order__created_at__range=(start_dt, end_dt)
        )
        .exclude(order__status__in=NON_REVENUE_STATUSES)
        .select_related("product")
    )
    agg: dict[str, dict] = {}
    for item in items:
        key = item.product_name
        entry = agg.setdefault(
            key,
            {
                "product_name": key,
                "units_sold": 0,
                "revenue": Decimal("0.00"),
                "cogs": Decimal("0.00"),
            },
        )
        entry["units_sold"] += item.quantity
        entry["revenue"] += item.line_total or Decimal("0.00")
        entry["cogs"] += (item.unit_cost or Decimal("0.00")) * item.quantity

    results = []
    for v in agg.values():
        rev = v["revenue"].quantize(Decimal("0.01"))
        cogs_val = v["cogs"].quantize(Decimal("0.01"))
        gp = (rev - cogs_val).quantize(Decimal("0.01"))
        margin = ((gp / rev) * Decimal("100")).quantize(Decimal("0.1")) if rev > 0 else Decimal("0.0")
        results.append(
            {
                "product_name": v["product_name"],
                "units_sold": v["units_sold"],
                "revenue": float(rev),
                "cogs": float(cogs_val),
                "gross_profit": float(gp),
                "margin_pct": float(margin),
            }
        )
    results.sort(key=lambda r: r["gross_profit"], reverse=True)
    return results


class ProductProfitabilityView(APIView):
    permission_classes = [IsBusinessMember]

    def get(self, request):
        business = get_request_business(request)
        if not business:
            return Response({"detail": "No active business."}, status=404)
        start_date, end_date, preset = resolve_date_range(request)
        return Response(
            {
                "currency": business.currency,
                "preset": preset,
                "date_from": start_date.isoformat(),
                "date_to": end_date.isoformat(),
                "products": compute_product_profitability(business, start_date, end_date),
            }
        )


class PlatformAdminOverviewView(APIView):
    permission_classes = [IsPlatformAdmin]

    def get(self, request):
        now = timezone.now()
        month_start = now.replace(day=1, hour=0, minute=0, second=0, microsecond=0)

        total_businesses = Business.objects.count()
        active_businesses = Business.objects.filter(is_active=True, is_suspended=False).count()
        suspended_businesses = Business.objects.filter(is_suspended=True).count()
        new_businesses_this_month = Business.objects.filter(created_at__gte=month_start).count()
        total_users = User.objects.count()
        total_orders = Order.objects.count()
        gmv = (
            Order.objects.exclude(status__in=NON_REVENUE_STATUSES).aggregate(
                t=Sum("total_amount")
            )["t"]
            or Decimal("0.00")
        )
        open_reports = PlatformReport.objects.filter(
            status__in=[PlatformReport.Status.OPEN, PlatformReport.Status.IN_REVIEW]
        ).count()

        subs_qs = BusinessSubscription.objects.select_related("plan", "business")
        active_subs = list(subs_qs.filter(status=BusinessSubscription.Status.ACTIVE))
        trial_accounts = subs_qs.filter(status=BusinessSubscription.Status.TRIAL).count()
        expired_subscriptions = subs_qs.filter(
            status__in=[BusinessSubscription.Status.EXPIRED, BusinessSubscription.Status.GRACE_PERIOD]
        ).count()
        cancelled_subscriptions = subs_qs.filter(
            status=BusinessSubscription.Status.CANCELLED
        ).count()

        mrr = Decimal("0.00")
        plan_dist_map: dict[str, dict] = {}
        paying_businesses = 0
        for s in active_subs:
            monthly_equiv = (
                (s.plan.price_annual / Decimal("12"))
                if s.billing_cycle == BusinessSubscription.BillingCycle.ANNUAL and s.plan.price_annual > 0
                else s.plan.price_monthly
            )
            mrr += monthly_equiv
            if monthly_equiv > 0:
                paying_businesses += 1
            entry = plan_dist_map.setdefault(
                s.plan.name,
                {"plan_name": s.plan.name, "count": 0, "mrr": Decimal("0.00")},
            )
            entry["count"] += 1
            entry["mrr"] += monthly_equiv

        mrr = mrr.quantize(Decimal("0.01"))
        arr = (mrr * Decimal("12")).quantize(Decimal("0.01"))
        arpu = (mrr / paying_businesses).quantize(Decimal("0.01")) if paying_businesses > 0 else Decimal("0.00")
        denom = len(active_subs) + cancelled_subscriptions + expired_subscriptions
        churn_rate_pct = round(((cancelled_subscriptions + expired_subscriptions) / denom) * 100, 1) if denom > 0 else 0.0

        invoices_qs = SubscriptionInvoice.objects.select_related("business", "plan")
        paid_inv_qs = invoices_qs.filter(status=SubscriptionInvoice.Status.PAID)
        failed_invoices_count = invoices_qs.filter(status=SubscriptionInvoice.Status.FAILED).count()
        paid_invoices_count = paid_inv_qs.count()
        total_inv_attempts = paid_invoices_count + failed_invoices_count
        payment_success_rate_pct = (
            round((paid_invoices_count / total_inv_attempts) * 100, 1)
            if total_inv_attempts > 0
            else 100.0
        )
        subscription_revenue = (
            paid_inv_qs.aggregate(t=Sum("amount"))["t"] or Decimal("0.00")
        ).quantize(Decimal("0.01"))

        recent_invoices = [
            {
                "id": str(inv.id),
                "invoice_number": inv.invoice_number,
                "business_name": inv.business.name,
                "plan_name": inv.plan.name,
                "billing_cycle": inv.billing_cycle,
                "amount": float(inv.amount),
                "currency": inv.currency,
                "status": inv.status,
                "created_at": inv.created_at.isoformat(),
            }
            for inv in invoices_qs[:8]
        ]

        open_tickets = SupportTicket.objects.filter(
            status__in=[SupportTicket.Status.OPEN, SupportTicket.Status.IN_PROGRESS]
        ).count()
        resolved_tickets = SupportTicket.objects.filter(
            status__in=[SupportTicket.Status.RESOLVED, SupportTicket.Status.CLOSED]
        ).count()

        plan_distribution = [
            {
                "plan_name": v["plan_name"],
                "count": v["count"],
                "mrr": float(v["mrr"].quantize(Decimal("0.01"))),
            }
            for v in sorted(plan_dist_map.values(), key=lambda x: x["mrr"], reverse=True)
        ]

        return Response(
            {
                "total_businesses": total_businesses,
                "active_businesses": active_businesses,
                "suspended_businesses": suspended_businesses,
                "new_businesses_this_month": new_businesses_this_month,
                "total_users": total_users,
                "total_orders": total_orders,
                "platform_gmv": float(gmv),
                "platform_subscription_revenue": float(subscription_revenue),
                "mrr": float(mrr),
                "arr": float(arr),
                "arpu": float(arpu),
                "churn_rate_pct": churn_rate_pct,
                "active_subscriptions": len(active_subs) + trial_accounts,
                "active_subscribers": len(active_subs),
                "trial_accounts": trial_accounts,
                "expired_subscriptions": expired_subscriptions,
                "cancelled_subscriptions": cancelled_subscriptions,
                "paid_invoices_count": paid_invoices_count,
                "failed_invoices_count": failed_invoices_count,
                "payment_success_rate_pct": payment_success_rate_pct,
                "plan_distribution": plan_distribution,
                "recent_invoices": recent_invoices,
                "open_reports": open_reports,
                "open_tickets": open_tickets,
                "resolved_tickets": resolved_tickets,
            }
        )
