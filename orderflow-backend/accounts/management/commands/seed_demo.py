from datetime import timedelta
from decimal import Decimal
from django.contrib.auth import get_user_model
from django.core.management.base import BaseCommand
from django.utils import timezone
from businesses.models import Business, BusinessMembership, PlatformReport
from categories.models import Category
from customers.models import Customer
from integrations.models import ChannelIntegration
from orders.models import Order, OrderItem, OrderStatusHistory, PromoCode
from payments.models import Payment
from products.models import Product, ProductVariation
from storefronts.models import StorefrontConfig
from subscriptions.models import BusinessSubscription, SubscriptionPlan

User = get_user_model()


class Command(BaseCommand):
    help = "Seeds realistic OrderFlow demo data for sellers, storefronts, and platform admin."

    def handle(self, *args, **options):
        self.stdout.write("Seeding OrderFlow demo data...")

        # 1. Subscription Plans
        starter, _ = SubscriptionPlan.objects.get_or_create(
            slug="starter",
            defaults={
                "name": "Starter",
                "description": "For solo WhatsApp & Instagram sellers.",
                "price_monthly": Decimal("0.00"),
                "max_products": 50,
                "max_orders_per_month": 200,
                "max_staff": 2,
                "has_whatsapp_api": False,
                "has_pdf_reports": True,
            },
        )
        growth, _ = SubscriptionPlan.objects.get_or_create(
            slug="growth",
            defaults={
                "name": "Growth",
                "description": "Multi-channel analytics, unlimited products, and team seats.",
                "price_monthly": Decimal("29.00"),
                "max_products": 500,
                "max_orders_per_month": 2500,
                "max_staff": 10,
                "has_whatsapp_api": True,
                "has_pdf_reports": True,
            },
        )
        SubscriptionPlan.objects.get_or_create(
            slug="scale",
            defaults={
                "name": "Scale",
                "description": "High-volume social commerce brands with priority support.",
                "price_monthly": Decimal("79.00"),
                "max_products": 10000,
                "max_orders_per_month": 50000,
                "max_staff": 50,
                "has_whatsapp_api": True,
                "has_pdf_reports": True,
            },
        )

        # 2. Platform Admin
        admin_user, created = User.objects.get_or_create(
            email="admin@orderflow.app",
            defaults={
                "username": "platform_admin",
                "first_name": "Elena",
                "last_name": "Vance",
                "role": User.Role.PLATFORM_ADMIN,
                "is_staff": True,
                "is_superuser": True,
                "is_verified": True,
            },
        )
        if created:
            admin_user.set_password("AdminPass123!")
            admin_user.save()

        # 3. Primary Demo Seller: LuxeAura Boutique
        seller, created = User.objects.get_or_create(
            email="seller@orderflow.app",
            defaults={
                "username": "luxeaura_owner",
                "first_name": "Maya",
                "last_name": "Lin",
                "phone": "+15552348901",
                "role": User.Role.BUSINESS_OWNER,
                "is_verified": True,
            },
        )
        if created:
            seller.set_password("SellerPass123!")
            seller.save()

        staff_user, created = User.objects.get_or_create(
            email="staff@orderflow.app",
            defaults={
                "username": "luxeaura_staff",
                "first_name": "Jordan",
                "last_name": "Reed",
                "phone": "+15552348902",
                "role": User.Role.BUSINESS_STAFF,
                "is_verified": True,
            },
        )
        if created:
            staff_user.set_password("StaffPass123!")
            staff_user.save()

        luxe, _ = Business.objects.get_or_create(
            slug="luxeaura-boutique",
            defaults={
                "owner": seller,
                "name": "LuxeAura Boutique",
                "description": "Curated minimalist fashion, leather handbags, and botanical skincare crafted for everyday elegance.",
                "email": "hello@luxeaura.shop",
                "phone": "+15552348901",
                "whatsapp_number": "15552348901",
                "instagram_handle": "@luxeaura.boutique",
                "address": "412 Mercer St, Suite 4B, New York, NY",
                "currency": "NGN",
                "state": "Lagos",
                "city": "Lekki",
                "category": "Fashion & Apparel",
                "onboarding_completed": True,
            },
        )
        BusinessMembership.objects.get_or_create(
            business=luxe, user=seller, defaults={"role": BusinessMembership.Role.OWNER}
        )
        BusinessMembership.objects.get_or_create(
            business=luxe, user=staff_user, defaults={"role": BusinessMembership.Role.STAFF}
        )
        StorefrontConfig.objects.get_or_create(
            business=luxe,
            defaults={
                "tagline": "Minimalist essentials delivered to your doorstep.",
                "accent_color": "#5B21B6",
                "welcome_message": "Order directly online or tap WhatsApp for instant styling assistance.",
                "delivery_fee_flat": Decimal("6.00"),
                "free_delivery_threshold": Decimal("120.00"),
                "is_published": True,
            },
        )
        BusinessSubscription.objects.get_or_create(
            business=luxe,
            defaults={"plan": growth, "status": BusinessSubscription.Status.ACTIVE},
        )

        # Categories for LuxeAura
        cat_bags, _ = Category.objects.get_or_create(
            business=luxe, slug="handbags", defaults={"name": "Handbags & Totes", "sort_order": 1}
        )
        cat_skin, _ = Category.objects.get_or_create(
            business=luxe, slug="skincare", defaults={"name": "Botanical Skincare", "sort_order": 2}
        )
        cat_acc, _ = Category.objects.get_or_create(
            business=luxe, slug="accessories", defaults={"name": "Jewelry & Accessories", "sort_order": 3}
        )

        products_spec = [
            {
                "slug": "amethyst-structured-tote",
                "name": "Amethyst Structured Leather Tote",
                "category": cat_bags,
                "sku": "LA-BAG-001",
                "description": "Full-grain pebbled vegan leather tote with gold-tone hardware and padded 14-inch laptop sleeve.",
                "base_price": Decimal("98.00"),
                "discount_type": Product.DiscountType.PERCENTAGE,
                "discount_value": Decimal("10.00"),
                "stock_quantity": 24,
                "is_featured": True,
                "primary_image_url": "https://images.unsplash.com/photo-1584917865442-de89df76afd3?auto=format&fit=crop&w=800&q=80",
                "variations": [
                    ("Color", "Deep Plum", Decimal("0.00"), 14),
                    ("Color", "Ivory Cream", Decimal("4.00"), 10),
                ],
            },
            {
                "slug": "velvet-glow-vitamin-c-serum",
                "name": "Velvet Glow Vitamin C Serum",
                "category": cat_skin,
                "sku": "LA-SKN-002",
                "description": "15% stabilized Vitamin C + hyaluronic acid brightening serum for radiant glass skin.",
                "base_price": Decimal("42.00"),
                "discount_type": Product.DiscountType.NONE,
                "discount_value": Decimal("0.00"),
                "stock_quantity": 38,
                "is_featured": True,
                "primary_image_url": "https://images.unsplash.com/photo-1620916566398-39f1143ab7be?auto=format&fit=crop&w=800&q=80",
                "variations": [
                    ("Size", "30ml Standard", Decimal("0.00"), 26),
                    ("Size", "50ml Deluxe", Decimal("16.00"), 12),
                ],
            },
            {
                "slug": "solstice-gold-hoop-earrings",
                "name": "Solstice 18K Vermeil Hoop Earrings",
                "category": cat_acc,
                "sku": "LA-ACC-003",
                "description": "Lightweight tarnish-resistant 18K gold vermeil everyday hoops with secure latch.",
                "base_price": Decimal("56.00"),
                "discount_type": Product.DiscountType.FIXED,
                "discount_value": Decimal("6.00"),
                "stock_quantity": 4,
                "low_stock_threshold": 5,
                "is_featured": True,
                "primary_image_url": "https://images.unsplash.com/photo-1535632066927-ab7c9ab60908?auto=format&fit=crop&w=800&q=80",
                "variations": [
                    ("Diameter", "20mm Classic", Decimal("0.00"), 4),
                ],
            },
            {
                "slug": "silk-satin-evening-clutch",
                "name": "Midnight Silk Satin Evening Clutch",
                "category": cat_bags,
                "sku": "LA-BAG-004",
                "description": "Hand-pleated silk satin clutch with detachable chain strap.",
                "base_price": Decimal("74.00"),
                "discount_type": Product.DiscountType.NONE,
                "discount_value": Decimal("0.00"),
                "stock_quantity": 12,
                "is_featured": False,
                "primary_image_url": "https://images.unsplash.com/photo-1566150905458-1bf1fc113f0d?auto=format&fit=crop&w=800&q=80",
                "variations": [],
            },
            {
                "slug": "rosewater-hydrating-mist",
                "name": "Damask Rosewater Hydrating Mist",
                "category": cat_skin,
                "sku": "LA-SKN-005",
                "description": "Organic steam-distilled rosewater toner for instant mid-day refresh.",
                "base_price": Decimal("28.00"),
                "discount_type": Product.DiscountType.NONE,
                "discount_value": Decimal("0.00"),
                "stock_quantity": 3,
                "low_stock_threshold": 6,
                "is_featured": False,
                "primary_image_url": "https://images.unsplash.com/photo-1608248597279-f99d160bfcbc?auto=format&fit=crop&w=800&q=80",
                "variations": [],
            },
        ]

        created_products = []
        for spec in products_spec:
            vars_list = spec.pop("variations")
            prod, p_created = Product.objects.get_or_create(
                business=luxe, slug=spec["slug"], defaults=spec
            )
            if p_created:
                for v_name, v_opt, v_adj, v_qty in vars_list:
                    ProductVariation.objects.create(
                        product=prod,
                        name=v_name,
                        option_value=v_opt,
                        price_adjustment=v_adj,
                        stock_quantity=v_qty,
                    )
            created_products.append(prod)

        # Customers for LuxeAura
        customers_spec = [
            ("Amara Okafor", "amara@example.com", "+15553011001", "@amara.styles", "210 W 29th St, New York, NY"),
            ("Chloe Bennett", "chloe.b@example.com", "+15553011002", "@chloebennett", "88 Pine St, Brooklyn, NY"),
            ("Sofia Alvarez", "sofia.a@example.com", "+15553011003", "@sofia.alvarez", "1450 Brickell Ave, Miami, FL"),
            ("Nadia Patel", "nadia.p@example.com", "+15553011004", "@nadiapatel", "742 Evergreen Ave, Austin, TX"),
            ("Liam Chen", "liam.c@example.com", "+15553011005", "@liamchen", "55 Market St, San Francisco, CA"),
        ]
        created_customers = []
        for full_name, email, phone, ig, addr in customers_spec:
            c, _ = Customer.objects.get_or_create(
                business=luxe,
                phone=phone,
                defaults={
                    "full_name": full_name,
                    "email": email,
                    "whatsapp_number": phone.replace("+", ""),
                    "instagram_handle": ig,
                    "shipping_address": addr,
                },
            )
            created_customers.append(c)

        # Seed orders if none exist yet
        if not Order.objects.filter(business=luxe).exists():
            now = timezone.now()
            demo_orders = [
                (0, Order.Channel.WHATSAPP, Order.Status.COMPLETED, "PAID", 10, [(0, 1), (1, 1)]),
                (1, Order.Channel.INSTAGRAM, Order.Status.DELIVERED, "PAID", 9, [(2, 2)]),
                (2, Order.Channel.STOREFRONT, Order.Status.COMPLETED, "PAID", 7, [(0, 1), (4, 2)]),
                (0, Order.Channel.WHATSAPP, Order.Status.SHIPPED, "PAID", 5, [(3, 1)]),
                (3, Order.Channel.INSTAGRAM, Order.Status.PROCESSING, "PARTIAL", 3, [(0, 2)]),
                (4, Order.Channel.STOREFRONT, Order.Status.PENDING, "UNPAID", 2, [(1, 2), (2, 1)]),
                (1, Order.Channel.TIKTOK, Order.Status.CONFIRMED, "PAID", 1, [(3, 1), (4, 1)]),
                (2, Order.Channel.WHATSAPP, Order.Status.CANCELLED, "UNPAID", 4, [(1, 1)]),
            ]
            for cust_idx, chan, st, pay_st, days_ago, item_pairs in demo_orders:
                cust = created_customers[cust_idx]
                order = Order.objects.create(
                    business=luxe,
                    customer=cust,
                    channel=chan,
                    status=st,
                    delivery_address=cust.shipping_address,
                    delivery_fee=Decimal("6.00"),
                    created_by=seller,
                )
                for p_idx, qty in item_pairs:
                    prod = created_products[p_idx]
                    OrderItem.objects.create(
                        order=order,
                        product=prod,
                        product_name=prod.name,
                        unit_price=prod.effective_price,
                        quantity=qty,
                    )
                order.recalculate_totals(save=True)
                Order.objects.filter(pk=order.pk).update(
                    created_at=now - timedelta(days=days_ago)
                )
                OrderStatusHistory.objects.create(
                    order=order, from_status="", to_status=st, changed_by=seller, note="Demo order seeded"
                )
                if pay_st == "PAID":
                    Payment.objects.create(
                        business=luxe,
                        order=order,
                        amount=order.total_amount,
                        method=Payment.Method.BANK_TRANSFER if chan == Order.Channel.WHATSAPP else Payment.Method.STRIPE,
                        status=Payment.Status.COMPLETED,
                        recorded_by=seller,
                    )
                elif pay_st == "PARTIAL":
                    Payment.objects.create(
                        business=luxe,
                        order=order,
                        amount=(order.total_amount / Decimal("2")).quantize(Decimal("0.01")),
                        method=Payment.Method.BANK_TRANSFER,
                        status=Payment.Status.COMPLETED,
                        notes="50% deposit received via transfer",
                        recorded_by=seller,
                    )

        ChannelIntegration.objects.get_or_create(
            business=luxe,
            channel=ChannelIntegration.ChannelType.WHATSAPP_BUSINESS_API,
            defaults={
                "is_enabled": False,
                "is_authorized": False,
                "status": ChannelIntegration.Status.DISCONNECTED,
            },
        )

        # Sample Promo Codes for LuxeAura
        PromoCode.objects.get_or_create(
            business=luxe,
            code="IG10",
            defaults={
                "description": "10% off for Instagram followers",
                "discount_type": PromoCode.DiscountType.PERCENTAGE,
                "discount_value": Decimal("10.00"),
                "min_order_amount": Decimal("0.00"),
                "is_active": True,
            },
        )
        PromoCode.objects.get_or_create(
            business=luxe,
            code="WELCOME15",
            defaults={
                "description": "$15 off orders over $80",
                "discount_type": PromoCode.DiscountType.FIXED,
                "discount_value": Decimal("15.00"),
                "min_order_amount": Decimal("80.00"),
                "is_active": True,
            },
        )

        # 4. Second Business for Multi-Tenant Isolation Demo
        seller2, created = User.objects.get_or_create(
            email="kicks@orderflow.app",
            defaults={
                "username": "urbankicks_owner",
                "first_name": "Devon",
                "last_name": "Brooks",
                "phone": "+15559876543",
                "role": User.Role.BUSINESS_OWNER,
                "is_verified": True,
            },
        )
        if created:
            seller2.set_password("SellerPass123!")
            seller2.save()

        kicks, _ = Business.objects.get_or_create(
            slug="urbankicks-studio",
            defaults={
                "owner": seller2,
                "name": "UrbanKicks Studio",
                "description": "Limited edition streetwear sneakers and custom drops.",
                "email": "drops@urbankicks.io",
                "phone": "+15559876543",
                "whatsapp_number": "15559876543",
                "instagram_handle": "@urbankicks.studio",
                "currency": "USD",
            },
        )
        BusinessMembership.objects.get_or_create(
            business=kicks, user=seller2, defaults={"role": BusinessMembership.Role.OWNER}
        )
        StorefrontConfig.objects.get_or_create(business=kicks)
        BusinessSubscription.objects.get_or_create(
            business=kicks,
            defaults={"plan": starter, "status": BusinessSubscription.Status.TRIAL},
        )
        Product.objects.get_or_create(
            business=kicks,
            slug="phantom-runner-v2",
            defaults={
                "name": "Phantom Runner V2",
                "sku": "UK-SNK-01",
                "description": "Breathable knit runner with sculpted sole.",
                "base_price": Decimal("145.00"),
                "stock_quantity": 18,
                "primary_image_url": "https://images.unsplash.com/photo-1542291026-7eec264c27ff?auto=format&fit=crop&w=800&q=80",
            },
        )

        # 5. Sample Platform Reports for Admin Panel
        PlatformReport.objects.get_or_create(
            subject="Delayed courier tracking update",
            defaults={
                "business": kicks,
                "reporter_email": "buyer.support@example.com",
                "description": "Customer reported tracking link took 48 hours to activate after shipment confirmation.",
                "status": PlatformReport.Status.OPEN,
            },
        )

        self.stdout.write(self.style.SUCCESS("OrderFlow demo data seeded successfully!"))
