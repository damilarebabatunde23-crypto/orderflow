from rest_framework.routers import DefaultRouter
from .views import BusinessViewSet, PlatformReportViewSet

router = DefaultRouter()
router.register("businesses", BusinessViewSet, basename="businesses")
router.register("admin/reports", PlatformReportViewSet, basename="platform-reports")

urlpatterns = router.urls
