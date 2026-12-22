from django.urls import path
from .views import (
    PublicCustomerOrdersView,
    PublicStorefrontCheckoutView,
    PublicStorefrontProductDetailView,
    PublicStorefrontView,
    SellerStorefrontConfigView,
)

urlpatterns = [
    path("storefront/config/", SellerStorefrontConfigView.as_view(), name="seller-storefront-config"),
    # Canonical /public/stores/<slug>/ routes (Phase 0 API convention)
    path("public/stores/<slug:slug>/", PublicStorefrontView.as_view(), name="public-store"),
    path(
        "public/stores/<slug:slug>/products/<slug:product_slug>/",
        PublicStorefrontProductDetailView.as_view(),
        name="public-store-product",
    ),
    path(
        "public/stores/<slug:slug>/checkout/",
        PublicStorefrontCheckoutView.as_view(),
        name="public-store-checkout",
    ),
    path(
        "public/stores/<slug:slug>/my-orders/",
        PublicCustomerOrdersView.as_view(),
        name="public-store-my-orders",
    ),
    # Backwards-compatible /storefronts/<slug>/ aliases
    path("storefronts/<slug:slug>/", PublicStorefrontView.as_view(), name="public-storefront"),
    path(
        "storefronts/<slug:slug>/products/<slug:product_slug>/",
        PublicStorefrontProductDetailView.as_view(),
        name="public-storefront-product",
    ),
    path(
        "storefronts/<slug:slug>/checkout/",
        PublicStorefrontCheckoutView.as_view(),
        name="public-storefront-checkout",
    ),
    path(
        "storefronts/<slug:slug>/my-orders/",
        PublicCustomerOrdersView.as_view(),
        name="public-customer-orders",
    ),
]
