from django.conf import settings
from django.contrib.auth import get_user_model
from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError as DjangoValidationError
from django.core.mail import send_mail
from rest_framework import generics, permissions, status, throttling, viewsets
from rest_framework.response import Response
from rest_framework.views import APIView
from rest_framework_simplejwt.exceptions import TokenError
from rest_framework_simplejwt.tokens import RefreshToken
from rest_framework_simplejwt.views import TokenObtainPairView
from core.audit import log_audit
from orderflow.permissions import IsPlatformAdmin
from .models import EmailVerification, PasswordReset
from .serializers import (
    OrderFlowTokenObtainPairSerializer,
    RegisterSerializer,
    UserSerializer,
)

User = get_user_model()


class AuthRateThrottle(throttling.AnonRateThrottle):
    scope = "auth"


class OrderFlowTokenObtainPairView(TokenObtainPairView):
    serializer_class = OrderFlowTokenObtainPairSerializer
    throttle_classes = [AuthRateThrottle]

    def post(self, request, *args, **kwargs):
        response = super().post(request, *args, **kwargs)
        if response.status_code == status.HTTP_200_OK:
            email = request.data.get("email", "")
            user = User.objects.filter(email__iexact=email).first()
            if user:
                membership = user.business_memberships.filter(is_active=True).first()
                log_audit(
                    "auth.login",
                    request=request,
                    actor=user,
                    business=membership.business if membership else None,
                )
        return response


class RegisterView(APIView):
    permission_classes = [permissions.AllowAny]
    throttle_classes = [AuthRateThrottle]

    def post(self, request):
        serializer = RegisterSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        user = serializer.save()
        membership = user.business_memberships.filter(is_active=True).first()
        log_audit(
            "auth.register",
            request=request,
            actor=user,
            business=membership.business if membership else None,
            metadata={"role": user.role},
        )
        refresh = RefreshToken.for_user(user)
        return Response(
            {
                "user": UserSerializer(user).data,
                "access": str(refresh.access_token),
                "refresh": str(refresh),
            },
            status=status.HTTP_201_CREATED,
        )


class LogoutView(APIView):
    """Blacklists the client's JWT refresh token and logs an audit event."""

    permission_classes = [permissions.IsAuthenticated]

    def post(self, request):
        refresh_token = request.data.get("refresh")
        if refresh_token:
            try:
                token = RefreshToken(refresh_token)
                token.blacklist()
            except TokenError:
                pass
        membership = request.user.business_memberships.filter(is_active=True).first()
        log_audit(
            "auth.logout",
            request=request,
            actor=request.user,
            business=membership.business if membership else None,
        )
        return Response({"detail": "Logged out successfully."}, status=status.HTTP_200_OK)


class MeView(generics.RetrieveUpdateAPIView):
    serializer_class = UserSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_object(self):
        return self.request.user


class AdminUserViewSet(viewsets.ModelViewSet):
    """Platform Super Administrator user management endpoint."""

    queryset = User.objects.all()
    serializer_class = UserSerializer
    permission_classes = [IsPlatformAdmin]
    search_fields = ["email", "username", "first_name", "last_name", "phone"]
    filterset_fields = ["role", "is_active"]


class ForgotPasswordView(APIView):
    """Creates a single-use expiring PasswordReset token and sends an email link."""

    permission_classes = [permissions.AllowAny]
    throttle_classes = [AuthRateThrottle]

    def post(self, request):
        email = (request.data.get("email") or "").strip().lower()
        if not email:
            return Response({"detail": "Email address is required."}, status=status.HTTP_400_BAD_REQUEST)

        user = User.objects.filter(email__iexact=email, is_active=True).first()
        if user:
            PasswordReset.objects.filter(user=user, is_used=False).update(is_used=True)
            reset = PasswordReset.objects.create(user=user)
            reset_url = f"{settings.FRONTEND_BASE_URL.rstrip('/')}/reset-password?token={reset.token}"
            send_mail(
                subject="Reset your OrderFlow NG password",
                message=f"Click here to reset your password (valid for 1 hour): {reset_url}",
                from_email=settings.DEFAULT_FROM_EMAIL,
                recipient_list=[user.email],
                fail_silently=True,
            )
            log_audit("auth.password_reset_requested", request=request, actor=user)

        return Response(
            {"detail": "If an account exists for that email, reset instructions have been sent."},
            status=status.HTTP_200_OK,
        )


class ResetPasswordView(APIView):
    """Validates a PasswordReset token and updates the user's Argon2 password hash."""

    permission_classes = [permissions.AllowAny]
    throttle_classes = [AuthRateThrottle]

    def post(self, request):
        token_str = (request.data.get("token") or "").strip()
        new_password = request.data.get("new_password") or ""
        if not token_str or not new_password:
            return Response(
                {"detail": "Reset token and new_password are required."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        reset = PasswordReset.objects.select_related("user").filter(token=token_str).first()
        if not reset or not reset.is_valid:
            return Response(
                {"detail": "Reset link is invalid or has expired."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        try:
            validate_password(new_password, user=reset.user)
        except DjangoValidationError as exc:
            return Response({"detail": " ".join(exc.messages)}, status=status.HTTP_400_BAD_REQUEST)

        user = reset.user
        user.set_password(new_password)
        user.save(update_fields=["password", "updated_at"])
        reset.is_used = True
        reset.save(update_fields=["is_used"])
        log_audit("auth.password_reset_completed", request=request, actor=user)
        return Response({"detail": "Password has been reset successfully."}, status=status.HTTP_200_OK)


class ResendVerificationView(APIView):
    """Issues a fresh EmailVerification token for the authenticated user."""

    permission_classes = [permissions.IsAuthenticated]

    def post(self, request):
        user = request.user
        if user.is_verified:
            return Response({"detail": "Email is already verified."}, status=status.HTTP_200_OK)
        EmailVerification.objects.filter(user=user, is_used=False).update(is_used=True)
        ver = EmailVerification.objects.create(user=user)
        verify_url = f"{settings.FRONTEND_BASE_URL.rstrip('/')}/verify-email?token={ver.token}"
        send_mail(
            subject="Verify your OrderFlow NG email",
            message=f"Confirm your email address (valid for 24 hours): {verify_url}",
            from_email=settings.DEFAULT_FROM_EMAIL,
            recipient_list=[user.email],
            fail_silently=True,
        )
        return Response({"detail": "Verification email sent."}, status=status.HTTP_200_OK)


class VerifyEmailView(APIView):
    """Confirms a user's email address using an EmailVerification token."""

    permission_classes = [permissions.AllowAny]

    def post(self, request):
        token_str = (request.data.get("token") or "").strip()
        if not token_str:
            return Response({"detail": "Verification token is required."}, status=status.HTTP_400_BAD_REQUEST)
        ver = EmailVerification.objects.select_related("user").filter(token=token_str).first()
        if not ver or not ver.is_valid:
            return Response(
                {"detail": "Verification link is invalid or has expired."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        user = ver.user
        user.is_verified = True
        user.save(update_fields=["is_verified", "updated_at"])
        ver.is_used = True
        ver.save(update_fields=["is_used"])
        log_audit("auth.email_verified", request=request, actor=user)
        return Response({"verified": True, "detail": "Email verified successfully."})
