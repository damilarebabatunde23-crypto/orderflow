from django.contrib.auth import get_user_model
from rest_framework import status
from rest_framework.test import APITestCase
from businesses.models import Business

User = get_user_model()


class Phase11AdminAndSupportTests(APITestCase):
    def setUp(self):
        reg = self.client.post(
            "/api/v1/auth/register/",
            {
                "email": "help.vendor@orderflowng.test",
                "password": "Password123!",
                "first_name": "Nkechi",
                "last_name": "Eze",
                "role": "BUSINESS_OWNER",
                "business_name": "Nkechi Hair NG",
            },
            format="json",
        )
        self.assertEqual(reg.status_code, status.HTTP_201_CREATED)
        self.owner_token = reg.data["access"]
        self.business = Business.objects.get(owner__email="help.vendor@orderflowng.test")

        self.admin = User.objects.create_user(
            username="admin_p11",
            email="admin.p11@orderflowng.test",
            password="AdminPassword123!",
            role=User.Role.PLATFORM_ADMIN,
            is_staff=True,
            is_superuser=True,
        )
        self.admin_token = self.client.post(
            "/api/v1/auth/login/",
            {"email": "admin.p11@orderflowng.test", "password": "AdminPassword123!"},
            format="json",
        ).data["access"]

    def auth(self, token):
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {token}")

    def test_support_ticket_lifecycle_and_super_admin_overview(self):
        # Owner submits ticket
        self.auth(self.owner_token)
        t_res = self.client.post(
            "/api/v1/support-tickets/",
            {
                "subject": "Paystack settlement question",
                "category": "PAYMENTS",
                "priority": "HIGH",
                "description": "How long does NIP settlement take?",
            },
            format="json",
        )
        self.assertEqual(t_res.status_code, status.HTTP_201_CREATED)
        ticket_id = t_res.data["id"]

        # Owner cannot change ticket resolution status (Admin-only)
        deny = self.client.patch(
            f"/api/v1/support-tickets/{ticket_id}/set-status/",
            {"status": "RESOLVED"},
            format="json",
        )
        self.assertEqual(deny.status_code, status.HTTP_403_FORBIDDEN)

        # Admin sees open ticket in overview & replies + resolves
        self.auth(self.admin_token)
        ov = self.client.get("/api/v1/admin/overview/")
        self.assertEqual(ov.status_code, status.HTTP_200_OK)
        self.assertEqual(ov.data["open_tickets"], 1)
        self.assertIn("platform_subscription_revenue", ov.data)

        rep = self.client.post(
            f"/api/v1/support-tickets/{ticket_id}/reply/",
            {"body": "Paystack settles into Nigerian bank accounts on T+1."},
            format="json",
        )
        self.assertEqual(rep.status_code, status.HTTP_201_CREATED)
        self.assertTrue(rep.data["is_admin_reply"])

        resolve = self.client.patch(
            f"/api/v1/support-tickets/{ticket_id}/set-status/",
            {"status": "RESOLVED"},
            format="json",
        )
        self.assertEqual(resolve.status_code, status.HTTP_200_OK)
        self.assertEqual(resolve.data["status"], "RESOLVED")
        self.assertIsNotNone(resolve.data["resolved_at"])
