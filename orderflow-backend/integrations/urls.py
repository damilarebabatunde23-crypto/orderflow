from django.urls import path
from rest_framework.routers import DefaultRouter
from .views import ChannelIntegrationViewSet, WhatsAppWebhookView

router = DefaultRouter()
router.register("integrations", ChannelIntegrationViewSet, basename="integrations")

urlpatterns = [
    path("webhooks/whatsapp/", WhatsAppWebhookView.as_view(), name="whatsapp-webhook"),
] + router.urls
