from django.conf import settings
from django.conf.urls.static import static
from django.contrib import admin
from django.http import JsonResponse
from django.urls import include, path, re_path
from django.views.static import serve
from drf_spectacular.views import SpectacularAPIView, SpectacularSwaggerView


def api_root(_request):
    return JsonResponse(
        {
            "service": "OrderFlow NG API",
            "tagline": "Sell smarter. Manage better.",
            "status": "ok",
            "version": "1.0.0",
            "endpoints": {
                "health": "/api/v1/health/",
                "api_v1": "/api/v1/",
                "swagger_docs": "/api/v1/docs/",
                "openapi_schema": "/api/v1/schema/",
                "django_admin": "/admin/",
            },
            "frontend_url": settings.FRONTEND_BASE_URL,
        }
    )


def health_check(_request):
    return JsonResponse(
        {
            "status": "ok",
            "service": "OrderFlow NG API",
            "version": "1.0.0",
        }
    )


api_v1_patterns = [
    path("health/", health_check, name="api-v1-health"),
    path("schema/", SpectacularAPIView.as_view(), name="api-schema"),
    path("docs/", SpectacularSwaggerView.as_view(url_name="api-schema"), name="api-docs"),
    path("", include("core.urls")),
    path("", include("accounts.urls")),
    path("", include("businesses.urls")),
    path("", include("categories.urls")),
    path("", include("products.urls")),
    path("", include("customers.urls")),
    path("", include("orders.urls")),
    path("", include("payments.urls")),
    path("", include("deliveries.urls")),
    path("", include("expenses.urls")),
    path("", include("notifications.urls")),
    path("", include("support.urls")),
    path("", include("storefronts.urls")),
    path("", include("integrations.urls")),
    path("", include("analytics.urls")),
    path("", include("subscriptions.urls")),
]

urlpatterns = [
    path("", api_root, name="api-root"),
    path("admin/", admin.site.urls),
    # Versioned API (/api/v1/...)
    path("api/v1/", include(api_v1_patterns)),
    # Backwards-compatible alias (/api/...)
    path("api/", include((api_v1_patterns, "api-compat"))),
]

if settings.DEBUG:
    urlpatterns += static(settings.MEDIA_URL, document_root=settings.MEDIA_ROOT)
else:
    urlpatterns += [
        re_path(r"^media/(?P<path>.*)$", serve, {"document_root": settings.MEDIA_ROOT}),
    ]
