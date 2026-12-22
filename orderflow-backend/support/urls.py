from rest_framework.routers import DefaultRouter
from .views import SupportTicketViewSet

router = DefaultRouter()
router.register("support-tickets", SupportTicketViewSet, basename="support-tickets")

urlpatterns = router.urls
