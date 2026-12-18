from django.urls import path
from .views import (
    PublicCustomerOrdersView,
    PublicStorefrontCheckoutView,
    PublicStorefrontView,
    SellerStorefrontConfigView,
)

urlpatterns = [
    path("storefront/config/", SellerStorefrontConfigView.as_view(), name="seller-storefront-config"),
    path("storefronts/<slug:slug>/", PublicStorefrontView.as_view(), name="public-storefront"),
    path("storefronts/<slug:slug>/checkout/", PublicStorefrontCheckoutView.as_view(), name="public-storefront-checkout"),
    path("storefronts/<slug:slug>/my-orders/", PublicCustomerOrdersView.as_view(), name="public-customer-orders"),
]
