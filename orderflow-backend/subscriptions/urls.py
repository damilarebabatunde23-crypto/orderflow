from rest_framework.routers import DefaultRouter
from .views import BusinessSubscriptionViewSet, SubscriptionPlanViewSet

router = DefaultRouter()
router.register("subscription-plans", SubscriptionPlanViewSet, basename="subscription-plans")
router.register("subscriptions", BusinessSubscriptionViewSet, basename="subscriptions")

urlpatterns = router.urls
