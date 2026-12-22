from datetime import timedelta
from decimal import Decimal
from django.contrib.auth import get_user_model
from django.core.management.base import BaseCommand
from django.utils import timezone
from businesses.models import Business, BusinessMembership
from categories.models import Category
from customers.models import Customer, CustomerNote
from deliveries.models import Delivery
from expenses.models import Expense, ensure_default_expense_categories
from orders.models import Order, OrderItem, OrderStatusHistory, PromoCode
from payments.models import Payment
from products.models import Product, ProductVariation, StockMovement
from storefronts.models import StorefrontConfig
from subscriptions.models import BusinessSubscription, SubscriptionPlan

User = get_user_model()


class Command(BaseCommand):
    help = "Idempotently seed OrderFlow NG with NGN subscription plans and a rich Nigerian demo store."

    def handle(self, *args, **options):
        self.stdout.write("Seeding OrderFlow NG plans...")
        plans_spec = [
            {
                "slug": "free-trial",
                "name": "Free Trial",
                "description": "14-day full access trial for new social-commerce vendors.",
                "currency": "NGN",
                "price_monthly": Decimal("0.00"),
                "trial_days": 14,
                "grace_period_days": 3,
                "max_products": 30,
                "max_orders_per_month": 100,
                "max_staff": 2,
                "has_whatsapp_api": False,
                "has_pdf_reports": True,
                "has_analytics_bi": True,
                "has_custom_domain": False,
            },
            {
                "slug": "starter",
                "name": "Starter",
                "description": "Built for solo Instagram & WhatsApp sellers starting out.",
                "currency": "NGN",
                "price_monthly": Decimal("5000.00"),
                "trial_days": 14,
                "grace_period_days": 5,
                "max_products": 100,
                "max_orders_per_month": 500,
                "max_staff": 3,
                "has_whatsapp_api": False,
                "has_pdf_reports": True,
                "has_analytics_bi": True,
                "has_custom_domain": False,
            },
            {
                "slug": "business",
                "name": "Business",
                "description": "For growing Nigerian brands with staff, riders & profit BI.",
                "currency": "NGN",
                "price_monthly": Decimal("12000.00"),
                "trial_days": 14,
                "grace_period_days": 7,
                "max_products": 1000,
                "max_orders_per_month": 5000,
                "max_staff": 12,
                "has_whatsapp_api": True,
                "has_pdf_reports": True,
                "has_analytics_bi": True,
                "has_custom_domain": True,
            },
            {
                "slug": "premium",
                "name": "Premium",
                "description": "High-volume retail teams needing unlimited scale & priority support.",
                "currency": "NGN",
                "price_monthly": Decimal("25000.00"),
                "trial_days": 14,
                "grace_period_days": 7,
                "max_products": 10000,
                "max_orders_per_month": 50000,
                "max_staff": 50,
                "has_whatsapp_api": True,
                "has_pdf_reports": True,
                "has_analytics_bi": True,
                "has_custom_domain": True,
            },
        ]
        plans = {}
        for spec in plans_spec:
            plan, _ = SubscriptionPlan.objects.update_or_create(
                slug=spec["slug"], defaults=spec
            )
            plans[spec["slug"]] = plan

        # Platform Super Admin
        admin, created_admin = User.objects.get_or_create(
            email="admin@orderflow.ng",
            defaults={
                "username": "orderflow_superadmin",
                "first_name": "OrderFlow",
                "last_name": "Admin",
                "role": User.Role.PLATFORM_ADMIN,
                "is_staff": True,
                "is_superuser": True,
                "is_verified": True,
            },
        )
        if created_admin:
            admin.set_password("AdminPass123!")
            admin.save()

        # Demo Business Owner
        owner, created_owner = User.objects.get_or_create(
            email="lara@orderflow.ng",
            defaults={
                "username": "lara_adeyemi",
                "first_name": "Lara",
                "last_name": "Adeyemi",
                "phone": "+2348091234567",
                "role": User.Role.BUSINESS_OWNER,
                "is_verified": True,
            },
        )
        if created_owner:
            owner.set_password("VendorPass123!")
            owner.save()

        business, _ = Business.objects.get_or_create(
            slug="laras-fashion",
            defaults={
                "owner": owner,
                "name": "Lara's Fashion NG",
                "category": "Fashion & Apparel",
                "description": "Ready-to-wear Adire silk boubous, luxury handbags, and evening wears crafted in Lagos.",
                "email": "orders@larasfashion.ng",
                "phone": "+2348091234567",
                "whatsapp_number": "2348091234567",
                "instagram_handle": "@larasfashion_ng",
                "address": "14 Admiralty Way, Lekki Phase 1",
                "state": "Lagos",
                "city": "Lekki",
                "currency": "NGN",
                "timezone": "Africa/Lagos",
                "onboarding_completed": True,
                "delivery_preferences": {
                    "offers_pickup": True,
                    "pickup_address": "14 Admiralty Way, Lekki Phase 1, Lagos",
                    "offers_nationwide_delivery": True,
                    "default_within_city_fee": 3000,
                    "default_interstate_fee": 6500,
                    "free_delivery_threshold": 150000,
                    "estimated_delivery_window": "Same-day Lagos · 2-4 days Nationwide",
                },
            },
        )
        BusinessMembership.objects.get_or_create(
            business=business,
            user=owner,
            defaults={"role": BusinessMembership.Role.OWNER, "is_active": True},
        )
        BusinessSubscription.objects.get_or_create(
            business=business,
            defaults={
                "plan": plans["business"],
                "status": BusinessSubscription.Status.ACTIVE,
                "current_period_end": timezone.now() + timedelta(days=30),
            },
        )
        StorefrontConfig.objects.get_or_create(
            business=business,
            defaults={
                "tagline": "Modern Lagos luxury ready-to-wear delivered nationwide.",
                "welcome_message": "Shop our latest drop! Instant Paystack or bank transfer checkout.",
                "delivery_fee_flat": Decimal("3000.00"),
                "free_delivery_threshold": Decimal("150000.00"),
                "is_published": True,
            },
        )
        ensure_default_expense_categories(business)

        # Sample team rider
        rider, created_rider = User.objects.get_or_create(
            email="rider@orderflow.ng",
            defaults={
                "username": "musa_rider",
                "first_name": "Musa",
                "last_name": "Sani",
                "phone": "+2348034445566",
                "role": User.Role.DELIVERY_STAFF,
            },
        )
        if created_rider:
            rider.set_password("RiderPass123!")
            rider.save()
        BusinessMembership.objects.get_or_create(
            business=business,
            user=rider,
            defaults={"role": BusinessMembership.Role.DELIVERY, "is_active": True},
        )

        # Categories & Products
        cat_dresses, _ = Category.objects.get_or_create(
            business=business, slug="adire-dresses", defaults={"name": "Adire & Silk Dresses"}
        )
        cat_bags, _ = Category.objects.get_or_create(
            business=business, slug="bags-clutches", defaults={"name": "Bags & Clutches"}
        )

        prod1, p1_created = Product.objects.get_or_create(
            business=business,
            slug="royal-adire-silk-boubou",
            defaults={
                "category": cat_dresses,
                "name": "Royal Adire Silk Boubou",
                "sku": "LF-BB-001",
                "description": "Flowy hand-dyed silk boubou with metallic neckline embroidery.",
                "base_price": Decimal("45000.00"),
                "cost_price": Decimal("21000.00"),
                "stock_quantity": 24,
                "low_stock_threshold": 5,
                "is_featured": True,
            },
        )
        if p1_created:
            ProductVariation.objects.create(
                product=prod1,
                name="Size",
                option_value="Standard (8-16)",
                price_adjustment=Decimal("0.00"),
                stock_quantity=16,
            )
            ProductVariation.objects.create(
                product=prod1,
                name="Size",
                option_value="Plus (18-22)",
                price_adjustment=Decimal("5000.00"),
                stock_quantity=8,
            )
            StockMovement.objects.create(
                business=business,
                product=prod1,
                delta=24,
                previous_quantity=0,
                new_quantity=24,
                reason=StockMovement.Reason.INITIAL,
                note="Initial seeded stock",
                actor=owner,
            )

        prod2, _ = Product.objects.get_or_create(
            business=business,
            slug="zaria-beaded-evening-clutch",
            defaults={
                "category": cat_bags,
                "name": "Zaria Beaded Evening Clutch",
                "sku": "LF-BG-002",
                "description": "Handcrafted velvet clutch with gold detachable chain.",
                "base_price": Decimal("28000.00"),
                "cost_price": Decimal("12000.00"),
                "stock_quantity": 4,
                "low_stock_threshold": 5,
                "is_featured": True,
            },
        )

        # Promo code
        PromoCode.objects.get_or_create(
            business=business,
            code="LARA10",
            defaults={
                "description": "10% off orders above ₦40,000",
                "discount_type": PromoCode.DiscountType.PERCENTAGE,
                "discount_value": Decimal("10.00"),
                "min_order_amount": Decimal("40000.00"),
            },
        )

        # Customer + Order + Payment + Delivery + Expense (if none exist yet)
        if not Order.objects.filter(business=business).exists():
            cust, _ = Customer.objects.get_or_create(
                business=business,
                phone="+2348098887766",
                defaults={
                    "full_name": "Chioma Okafor",
                    "email": "chioma@example.ng",
                    "whatsapp_number": "+2348098887766",
                    "instagram_handle": "@chioma_luxe",
                    "state": "Lagos",
                    "city": "Ikoyi",
                    "shipping_address": "18 Bourdillon Road, Ikoyi, Lagos",
                    "segment": Customer.Segment.VIP,
                    "whatsapp_opt_in": True,
                    "marketing_opt_in": True,
                },
            )
            CustomerNote.objects.create(
                customer=cust,
                author=owner,
                body="VIP client — prefers Saturday afternoon dispatch.",
            )
            order = Order.objects.create(
                business=business,
                customer=cust,
                channel=Order.Channel.INSTAGRAM,
                status=Order.Status.DELIVERED,
                delivery_fee=Decimal("3000.00"),
                delivery_address=cust.shipping_address,
                created_by=owner,
            )
            OrderItem.objects.create(
                order=order,
                product=prod1,
                product_name=prod1.name,
                unit_price=prod1.base_price,
                unit_cost=prod1.cost_price,
                quantity=2,
            )
            OrderItem.objects.create(
                order=order,
                product=prod2,
                product_name=prod2.name,
                unit_price=prod2.base_price,
                unit_cost=prod2.cost_price,
                quantity=1,
            )
            order.recalculate_totals(save=True)
            OrderStatusHistory.objects.create(
                order=order,
                from_status="NEW_ORDER",
                to_status="DELIVERED",
                changed_by=owner,
                note="Seeded completed order",
            )
            Payment.objects.create(
                business=business,
                order=order,
                amount=order.total_amount,
                method=Payment.Method.BANK_TRANSFER,
                status=Payment.Status.COMPLETED,
                is_verified=True,
                verified_by=owner,
                verified_at=timezone.now(),
                sender_name="Chioma Okafor",
                bank_name="GTBank",
                provider_reference="SEED-GTB-0001",
                recorded_by=owner,
            )
            Delivery.objects.create(
                business=business,
                order=order,
                assigned_rider=rider,
                rider_name="Musa Sani",
                rider_phone=rider.phone,
                delivery_charge=Decimal("3000.00"),
                rider_payout_cost=Decimal("2000.00"),
                recipient_name=cust.full_name,
                recipient_phone=cust.phone,
                delivery_address=cust.shipping_address,
                state="Lagos",
                city="Ikoyi",
                status=Delivery.Status.DELIVERED,
                delivered_at=timezone.now(),
                created_by=owner,
            )
            Expense.objects.create(
                business=business,
                title="Branded Luxury Gift Boxes (100 pcs)",
                expense_type=Expense.ExpenseType.PACKAGING,
                amount=Decimal("18000.00"),
                expense_date=timezone.localdate(),
                vendor_name="Lagos Packaging Hub",
                reference="SEED-EXP-001",
                recorded_by=owner,
            )
            Expense.objects.create(
                business=business,
                title="Instagram Reels Sponsored Drop",
                expense_type=Expense.ExpenseType.ADVERTISING,
                amount=Decimal("12000.00"),
                expense_date=timezone.localdate(),
                vendor_name="Meta Ads",
                reference="SEED-EXP-002",
                recorded_by=owner,
            )

        self.stdout.write(
            self.style.SUCCESS(
                "OrderFlow NG seeded successfully!\n"
                "  Super Admin : admin@orderflow.ng / AdminPass123!\n"
                "  Demo Vendor : lara@orderflow.ng  / VendorPass123! (/store/laras-fashion)\n"
                "  Demo Rider  : rider@orderflow.ng / RiderPass123!"
            )
        )
