from django.urls import path
from rest_framework.routers import DefaultRouter
from .views import (
    OrderViewSet,
    PromoCodeViewSet,
    PublicOrderReceiptView,
    PublicOrderTrackingView,
)

router = DefaultRouter()
router.register("orders", OrderViewSet, basename="orders")
router.register("promo-codes", PromoCodeViewSet, basename="promo-codes")

urlpatterns = [
    path("track/<str:order_number>/", PublicOrderTrackingView.as_view(), name="public-order-track"),
    path("track/<str:order_number>/receipt/", PublicOrderReceiptView.as_view(), name="public-order-receipt"),
] + router.urls
