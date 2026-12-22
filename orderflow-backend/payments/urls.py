from rest_framework.routers import DefaultRouter
from .views import PaymentViewSet, RefundViewSet

router = DefaultRouter()
router.register("payments", PaymentViewSet, basename="payments")
router.register("refunds", RefundViewSet, basename="refunds")

urlpatterns = router.urls
