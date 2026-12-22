import io
from decimal import Decimal
from django.contrib.auth import get_user_model
from django.core.files.uploadedfile import SimpleUploadedFile
from PIL import Image
from rest_framework import status
from rest_framework.test import APITestCase
from businesses.models import Business, BusinessMembership
from products.models import Product, StockMovement

User = get_user_model()


def _make_valid_png(name="pod.png", size=(120, 120), color=(109, 40, 217)):
    buf = io.BytesIO()
    img = Image.new("RGB", size, color)
    img.save(buf, format="PNG")
    buf.seek(0)
    return SimpleUploadedFile(name, buf.read(), content_type="image/png")


class Phase7DeliveriesAndRiderRBACTests(APITestCase):
    def setUp(self):
        reg = self.client.post(
            "/api/v1/auth/register/",
            {
                "email": "logistics.owner@orderflowng.test",
                "password": "Password123!",
                "first_name": "Bisi",
                "last_name": "Ade",
                "role": "BUSINESS_OWNER",
                "business_name": "Bisi Treats NG",
                "whatsapp_number": "2348091112222",
            },
            format="json",
        )
        self.assertEqual(reg.status_code, status.HTTP_201_CREATED)
        self.owner_token = reg.data["access"]
        self.business = Business.objects.get(owner__email="logistics.owner@orderflowng.test")

        # Upgrade staff cap so we can test 2 riders + owner
        sub = self.business.subscription
        sub.plan.max_staff = 10
        sub.plan.save()

        self.rider_a = User.objects.create_user(
            username="rider_alpha",
            email="rider.a@orderflowng.test",
            password="Password123!",
            first_name="Musa",
            last_name="Rider",
            phone="+2348030001111",
            role=User.Role.DELIVERY_STAFF,
        )
        BusinessMembership.objects.create(
            user=self.rider_a,
            business=self.business,
            role=BusinessMembership.Role.DELIVERY,
            is_active=True,
        )
        self.rider_a_token = self.client.post(
            "/api/v1/auth/login/",
            {"email": "rider.a@orderflowng.test", "password": "Password123!"},
            format="json",
        ).data["access"]

        self.rider_b = User.objects.create_user(
            username="rider_beta",
            email="rider.b@orderflowng.test",
            password="Password123!",
            first_name="Seyi",
            last_name="Rider",
            phone="+2348030002222",
            role=User.Role.DELIVERY_STAFF,
        )
        BusinessMembership.objects.create(
            user=self.rider_b,
            business=self.business,
            role=BusinessMembership.Role.DELIVERY,
            is_active=True,
        )
        self.rider_b_token = self.client.post(
            "/api/v1/auth/login/",
            {"email": "rider.b@orderflowng.test", "password": "Password123!"},
            format="json",
        ).data["access"]

        self.product = Product.objects.create(
            business=self.business,
            name="Celebration Cake Box",
            base_price=Decimal("35000.00"),
            cost_price=Decimal("18000.00"),
            stock_quantity=10,
        )

    def auth(self, token):
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {token}")

    def _create_order(self, name="Ada Obi", address="10 Marina Rd, Lagos", qty=1):
        self.auth(self.owner_token)
        res = self.client.post(
            "/api/v1/orders/",
            {
                "customer_name": name,
                "customer_phone": "+2348081234567",
                "channel": "WHATSAPP",
                "delivery_fee": "2500.00",
                "delivery_address": address,
                "items": [{"product": str(self.product.id), "quantity": qty}],
            },
            format="json",
        )
        self.assertEqual(res.status_code, status.HTTP_201_CREATED)
        return res.data

    def test_delivery_creation_rider_scoping_and_proof_upload(self):
        order_a = self._create_order(name="Ada Obi")
        order_b = self._create_order(name="Kola Ade")

        # Owner creates delivery A (assigned to Rider A) and delivery B (unassigned)
        self.auth(self.owner_token)
        dlv_a = self.client.post(
            "/api/v1/deliveries/",
            {
                "order": order_a["id"],
                "provider_type": "INTERNAL_RIDER",
                "assigned_rider": str(self.rider_a.id),
                "rider_payout_cost": "1500.00",
            },
            format="json",
        )
        self.assertEqual(dlv_a.status_code, status.HTTP_201_CREATED)
        self.assertEqual(dlv_a.data["status"], "ASSIGNED")
        self.assertEqual(dlv_a.data["recipient_name"], "Ada Obi")
        self.assertEqual(Decimal(dlv_a.data["delivery_charge"]), Decimal("2500.00"))
        dlv_a_id = dlv_a.data["id"]

        dlv_b = self.client.post(
            "/api/v1/deliveries/",
            {
                "order": order_b["id"],
                "provider_type": "GIG_LOGISTICS",
                "external_provider_ref": "GIG-990022",
            },
            format="json",
        )
        self.assertEqual(dlv_b.status_code, status.HTTP_201_CREATED)
        self.assertEqual(dlv_b.data["status"], "PENDING_ASSIGNMENT")

        # Duplicate delivery for same order is rejected
        dup_dlv = self.client.post(
            "/api/v1/deliveries/",
            {"order": order_a["id"], "provider_type": "INTERNAL_RIDER"},
            format="json",
        )
        self.assertEqual(dup_dlv.status_code, status.HTTP_400_BAD_REQUEST)

        # Rider A strictly sees ONLY their assigned delivery
        self.auth(self.rider_a_token)
        list_a = self.client.get("/api/v1/deliveries/")
        self.assertEqual(list_a.status_code, status.HTTP_200_OK)
        self.assertEqual(list_a.data["count"], 1)
        self.assertEqual(list_a.data["results"][0]["id"], dlv_a_id)

        # Rider B sees 0 deliveries
        self.auth(self.rider_b_token)
        list_b = self.client.get("/api/v1/deliveries/")
        self.assertEqual(list_b.status_code, status.HTTP_200_OK)
        self.assertEqual(list_b.data["count"], 0)

        # Rider A cannot create deliveries or reassign riders
        forbidden_create = self.client.post(
            "/api/v1/deliveries/",
            {"order": order_b["id"], "provider_type": "INTERNAL_RIDER"},
            format="json",
        )
        self.assertEqual(forbidden_create.status_code, status.HTTP_403_FORBIDDEN)

        # Rider A updates delivery to IN_TRANSIT -> order syncs to OUT_FOR_DELIVERY
        self.auth(self.rider_a_token)
        transit = self.client.patch(
            f"/api/v1/deliveries/{dlv_a_id}/update-status/",
            {"status": "IN_TRANSIT", "note": "Left bakery"},
            format="json",
        )
        self.assertEqual(transit.status_code, status.HTTP_200_OK)
        self.assertIsNotNone(transit.data["dispatched_at"])

        order_check = self.client.get(f"/api/v1/orders/{order_a['id']}/")
        self.assertEqual(order_check.data["status"], "OUT_FOR_DELIVERY")

        # Malicious non-image proof is rejected
        fake_proof = SimpleUploadedFile(
            "bad.png", b"not-a-real-image", content_type="image/png"
        )
        bad_upload = self.client.post(
            f"/api/v1/deliveries/{dlv_a_id}/upload-proof/",
            {"image": fake_proof, "recipient_received_by": "Ada Obi"},
            format="multipart",
        )
        self.assertEqual(bad_upload.status_code, status.HTTP_400_BAD_REQUEST)

        # Valid PNG proof upload succeeds & auto-marks Delivery + Order DELIVERED
        ok_upload = self.client.post(
            f"/api/v1/deliveries/{dlv_a_id}/upload-proof/",
            {
                "image": _make_valid_png(),
                "recipient_received_by": "Ada Obi (Front Desk)",
                "note": "Handed over intact",
                "mark_delivered": "true",
            },
            format="multipart",
        )
        self.assertEqual(ok_upload.status_code, status.HTTP_201_CREATED)
        self.assertEqual(ok_upload.data["recipient_received_by"], "Ada Obi (Front Desk)")

        # Public tracking exposes safe delivery_info & proof_confirmed
        self.client.credentials()
        track = self.client.get(f"/api/v1/track/{order_a['order_number']}/")
        self.assertEqual(track.status_code, status.HTTP_200_OK)
        self.assertEqual(track.data["status"], "DELIVERED")
        self.assertTrue(track.data["delivery_info"]["proof_confirmed"])
        self.assertEqual(
            track.data["delivery_info"]["received_by"], "Ada Obi (Front Desk)"
        )

    def test_failed_delivery_and_return_restores_stock_and_summary(self):
        order = self._create_order(name="Emeka Eze", qty=2)
        self.product.refresh_from_db()
        self.assertEqual(self.product.stock_quantity, 8)

        self.auth(self.owner_token)
        dlv = self.client.post(
            "/api/v1/deliveries/",
            {
                "order": order["id"],
                "provider_type": "INTERNAL_RIDER",
                "assigned_rider": str(self.rider_a.id),
                "rider_payout_cost": "2000.00",
            },
            format="json",
        )
        self.assertEqual(dlv.status_code, status.HTTP_201_CREATED)
        dlv_id = dlv.data["id"]

        # Rider records failed delivery attempt -> attempts_count=1, Order ON_HOLD
        self.auth(self.rider_a_token)
        fail_res = self.client.post(
            f"/api/v1/deliveries/{dlv_id}/record-failure/",
            {"failure_reason": "Customer phone switched off at gate"},
            format="json",
        )
        self.assertEqual(fail_res.status_code, status.HTTP_200_OK)
        self.assertEqual(fail_res.data["status"], "FAILED")
        self.assertEqual(fail_res.data["attempts_count"], 1)

        order_hold = self.client.get(f"/api/v1/orders/{order['id']}/")
        self.assertEqual(order_hold.data["status"], "ON_HOLD")

        # Mark delivery RETURNED -> order RETURNED and stock restored (+2 -> 10)
        self.auth(self.owner_token)
        ret_res = self.client.patch(
            f"/api/v1/deliveries/{dlv_id}/update-status/",
            {"status": "RETURNED", "note": "Returned to bakery unopened"},
            format="json",
        )
        self.assertEqual(ret_res.status_code, status.HTTP_200_OK)
        self.product.refresh_from_db()
        self.assertEqual(self.product.stock_quantity, 10)
        self.assertEqual(
            StockMovement.objects.filter(
                product=self.product, reason=StockMovement.Reason.RETURN
            ).count(),
            1,
        )

        # Summary & Riders endpoints work cleanly
        riders_res = self.client.get("/api/v1/deliveries/riders/")
        self.assertEqual(riders_res.status_code, status.HTTP_200_OK)
        self.assertGreaterEqual(len(riders_res.data), 2)

        summary_res = self.client.get("/api/v1/deliveries/summary/")
        self.assertEqual(summary_res.status_code, status.HTTP_200_OK)
        self.assertEqual(summary_res.data["total_deliveries"], 1)
        self.assertEqual(
            Decimal(summary_res.data["total_rider_payout_costs"]), Decimal("2000.00")
        )
        self.assertFalse(summary_res.data["gps_tracking_enabled"])

        # Bulk assign & honest 3PL adapter status check
        bulk_res = self.client.post(
            "/api/v1/deliveries/bulk-assign/",
            {"delivery_ids": [dlv_id], "assigned_rider": str(self.rider_b.id)},
            format="json",
        )
        self.assertEqual(bulk_res.status_code, status.HTTP_200_OK)
        self.assertEqual(bulk_res.data["assigned_count"], 1)

        prov_res = self.client.get(f"/api/v1/deliveries/{dlv_id}/provider-status/")
        self.assertEqual(prov_res.status_code, status.HTTP_200_OK)
        self.assertFalse(prov_res.data["gps_tracking_available"])
