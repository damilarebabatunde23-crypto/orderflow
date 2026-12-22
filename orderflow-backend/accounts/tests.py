from datetime import timedelta
from django.contrib.auth import get_user_model
from django.utils import timezone
from rest_framework import status
from rest_framework.test import APITestCase
from accounts.models import EmailVerification, PasswordReset

User = get_user_model()


class AccountsAuthFlowsTests(APITestCase):
    def setUp(self):
        reg = self.client.post(
            "/api/v1/auth/register/",
            {
                "email": "security@orderflowng.test",
                "password": "OldStrongPassword1!",
                "first_name": "Ada",
                "last_name": "Okoro",
                "role": "BUSINESS_OWNER",
                "business_name": "Ada Luxe NG",
            },
            format="json",
        )
        self.assertEqual(reg.status_code, status.HTTP_201_CREATED)
        self.access = reg.data["access"]
        self.user = User.objects.get(email="security@orderflowng.test")

    def test_forgot_and_reset_password_single_use_and_expiry(self):
        req_res = self.client.post(
            "/api/v1/auth/forgot-password/",
            {"email": "security@orderflowng.test"},
            format="json",
        )
        self.assertEqual(req_res.status_code, status.HTTP_200_OK)
        reset_obj = PasswordReset.objects.get(user=self.user, is_used=False)

        # Reset password succeeds
        done_res = self.client.post(
            "/api/v1/auth/reset-password/",
            {"token": reset_obj.token, "new_password": "NewStrongPassword2!"},
            format="json",
        )
        self.assertEqual(done_res.status_code, status.HTTP_200_OK)

        # Reusing the same token must fail
        reuse_res = self.client.post(
            "/api/v1/auth/reset-password/",
            {"token": reset_obj.token, "new_password": "AnotherPassword3!"},
            format="json",
        )
        self.assertEqual(reuse_res.status_code, status.HTTP_400_BAD_REQUEST)

        # Login with new password succeeds & Argon2 hash active
        login = self.client.post(
            "/api/v1/auth/login/",
            {"email": "security@orderflowng.test", "password": "NewStrongPassword2!"},
            format="json",
        )
        self.assertEqual(login.status_code, status.HTTP_200_OK)
        self.user.refresh_from_db()
        self.assertTrue(self.user.password.startswith("argon2$"))

        # Expired token is rejected
        expired = PasswordReset.objects.create(
            user=self.user, expires_at=timezone.now() - timedelta(minutes=5)
        )
        exp_res = self.client.post(
            "/api/v1/auth/reset-password/",
            {"token": expired.token, "new_password": "ExpiredTryPassword4!"},
            format="json",
        )
        self.assertEqual(exp_res.status_code, status.HTTP_400_BAD_REQUEST)

    def test_email_verification_flow(self):
        self.assertFalse(self.user.is_verified)
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {self.access}")
        send_res = self.client.post("/api/v1/auth/resend-verification/")
        self.assertEqual(send_res.status_code, status.HTTP_200_OK)
        ver = EmailVerification.objects.get(user=self.user, is_used=False)

        self.client.credentials()
        verify_res = self.client.post(
            "/api/v1/auth/verify-email/", {"token": ver.token}, format="json"
        )
        self.assertEqual(verify_res.status_code, status.HTTP_200_OK)
        self.assertTrue(verify_res.data["verified"])
        self.user.refresh_from_db()
        self.assertTrue(self.user.is_verified)
