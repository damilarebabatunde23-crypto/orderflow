from django.contrib.auth import get_user_model
from rest_framework import status
from rest_framework.test import APITestCase
from businesses.models import Business
from core.crypto import decrypt_secret
from customers.models import Customer
from integrations.models import ChannelIntegration, MessageLog
from notifications.models import Notification
from notifications.services import notify_user
from products.models import Product

User = get_user_model()


class Phase9MessagingAndNotificationsTests(APITestCase):
    def setUp(self):
        reg = self.client.post(
            "/api/v1/auth/register/",
            {
                "email": "comms.owner@orderflowng.test",
                "password": "Password123!",
                "first_name": "Yemi",
                "last_name": "Bello",
                "role": "BUSINESS_OWNER",
                "business_name": "Yemi Beauty Hub",
                "whatsapp_number": "2348011112222",
            },
            format="json",
        )
        self.assertEqual(reg.status_code, status.HTTP_201_CREATED)
        self.owner_token = reg.data["access"]
        self.owner = User.objects.get(email="comms.owner@orderflowng.test")
        self.business = Business.objects.get(owner=self.owner)
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {self.owner_token}")

        self.product = Product.objects.create(
            business=self.business,
            name="Matte Lip Kit",
            base_price="12000.00",
            stock_quantity=15,
        )

    def test_encrypted_whatsapp_token_and_webhook_status_updates(self):
        save_res = self.client.post(
            "/api/v1/integrations/",
            {
                "channel": "WHATSAPP_BUSINESS_API",
                "is_enabled": True,
                "is_authorized": True,
                "phone_number_id": "1029384756",
                "waba_id": "99887766",
                "webhook_verify_token": "verify_secret_ng",
                "access_token": "EAAG_SUPER_SECRET_META_TOKEN",
            },
            format="json",
        )
        self.assertEqual(save_res.status_code, status.HTTP_200_OK)
        self.assertTrue(save_res.data["has_access_token"])
        self.assertNotIn("access_token", save_res.data)
        self.assertEqual(save_res.data["status"], "CONNECTED")

        # Stored token in DB is Fernet-encrypted
        integ = ChannelIntegration.objects.get(business=self.business)
        self.assertTrue(integ.access_token.startswith("enc::"))
        self.assertEqual(decrypt_secret(integ.access_token), "EAAG_SUPER_SECRET_META_TOKEN")

        # Webhook verification handshake succeeds with matching verify token
        self.client.credentials()
        verify_ok = self.client.get(
            "/api/v1/webhooks/whatsapp/?hub.mode=subscribe&hub.verify_token=verify_secret_ng&hub.challenge=12345"
        )
        self.assertEqual(verify_ok.status_code, status.HTTP_200_OK)
        self.assertEqual(verify_ok.data, 12345)

        # Webhook delivery receipt updates matching MessageLog
        log = MessageLog.objects.create(
            business=self.business,
            recipient_phone="2348099990000",
            delivery_mode=MessageLog.DeliveryMode.WHATSAPP_CLOUD_API,
            message_body="Order confirmed!",
            external_message_id="wamid.HBgLMjM0",
            status="SENT",
        )
        hook_post = self.client.post(
            "/api/v1/webhooks/whatsapp/",
            {
                "entry": [
                    {
                        "changes": [
                            {
                                "value": {
                                    "statuses": [
                                        {"id": "wamid.HBgLMjM0", "status": "delivered"}
                                    ]
                                }
                            }
                        ]
                    }
                ]
            },
            format="json",
        )
        self.assertEqual(hook_post.status_code, status.HTTP_200_OK)
        self.assertEqual(hook_post.data["statuses_updated"], 1)
        log.refresh_from_db()
        self.assertEqual(log.status, "DELIVERED")

    def test_marketing_opt_in_enforcement_and_manual_fallback(self):
        opted_in_cust = Customer.objects.create(
            business=self.business,
            full_name="Opted In Buyer",
            phone="+2348022220001",
            segment="VIP",
            marketing_opt_in=True,
        )
        opted_out_cust = Customer.objects.create(
            business=self.business,
            full_name="Opted Out Buyer",
            phone="+2348022220002",
            segment="VIP",
            marketing_opt_in=False,
        )

        # Follow-up audience strictly returns opted-in customers only
        aud_res = self.client.get("/api/v1/integrations/followup-audience/?segment=VIP")
        self.assertEqual(aud_res.status_code, status.HTTP_200_OK)
        self.assertEqual(len(aud_res.data), 1)
        self.assertEqual(aud_res.data[0]["id"], str(opted_in_cust.id))

        # Sending marketing follow-up to opted-out buyer is blocked (403)
        blocked = self.client.post(
            "/api/v1/integrations/send-followup/",
            {"customer": str(opted_out_cust.id), "message": "New restock is live!"},
            format="json",
        )
        self.assertEqual(blocked.status_code, status.HTTP_403_FORBIDDEN)

        # Sending to opted-in buyer without Cloud API returns honest manual wa.me fallback
        ok = self.client.post(
            "/api/v1/integrations/send-followup/",
            {"customer": str(opted_in_cust.id), "message": "Hi! New lip kits are now live."},
            format="json",
        )
        self.assertEqual(ok.status_code, status.HTTP_200_OK)
        self.assertEqual(ok.data["mode"], "MANUAL_SHARE_LINK")
        self.assertFalse(ok.data["sent"])
        self.assertIn("https://wa.me/", ok.data["whatsapp_link"])

        # Email notification sends via console backend & creates in-app notification
        email_res = self.client.post(
            "/api/v1/integrations/send-email-notification/",
            {
                "email": "buyer@example.ng",
                "subject": "Order Ready",
                "message": "Your order is packed and ready for dispatch.",
            },
            format="json",
        )
        self.assertEqual(email_res.status_code, status.HTTP_200_OK)
        self.assertTrue(email_res.data["sent"])

    def test_in_app_notifications_unread_and_mark_read(self):
        n1 = notify_user(
            recipient=self.owner,
            title="New Storefront Order",
            message="Order #OF-1001 received",
            category=Notification.Category.ORDER,
            business=self.business,
        )
        notify_user(
            recipient=self.owner,
            title="Bank Transfer Pending",
            message="Buyer submitted NIP reference",
            category=Notification.Category.PAYMENT,
            business=self.business,
        )

        cnt = self.client.get("/api/v1/notifications/unread-count/")
        self.assertEqual(cnt.status_code, status.HTTP_200_OK)
        self.assertEqual(cnt.data["unread_count"], 2)

        mr = self.client.post(f"/api/v1/notifications/{n1.id}/mark-read/")
        self.assertEqual(mr.status_code, status.HTTP_200_OK)
        self.assertTrue(mr.data["is_read"])

        all_read = self.client.post("/api/v1/notifications/mark-all-read/")
        self.assertEqual(all_read.status_code, status.HTTP_200_OK)
        self.assertEqual(all_read.data["marked_read"], 1)

    def test_automation_rules_variable_rendering_disconnect_and_stop_opt_out(self):
        # Auto-seeds all 8 lifecycle automation rules
        rules_res = self.client.get("/api/v1/integrations/automation-rules/")
        self.assertEqual(rules_res.status_code, status.HTTP_200_OK)
        self.assertEqual(len(rules_res.data), 8)

        # Create order & trigger order_confirmed event (manual fallback when disconnected)
        ord_res = self.client.post(
            "/api/v1/orders/",
            {
                "customer_name": "Kola Ade",
                "customer_phone": "+2348077778888",
                "channel": "WHATSAPP",
                "items": [{"product": str(self.product.id), "quantity": 1}],
            },
            format="json",
        )
        self.assertEqual(ord_res.status_code, status.HTTP_201_CREATED)
        order_id = ord_res.data["id"]

        trig = self.client.post(
            "/api/v1/integrations/trigger-order-event/",
            {"order": order_id, "event_key": "order_confirmed"},
            format="json",
        )
        self.assertEqual(trig.status_code, status.HTTP_200_OK)
        self.assertTrue(trig.data["triggered"])
        self.assertEqual(trig.data["mode"], "MANUAL_SHARE_LINK")

        log = MessageLog.objects.get(id=trig.data["log_id"])
        self.assertIn("Kola Ade", log.message_body)
        self.assertIn("Yemi Beauty Hub", log.message_body)
        self.assertIn(ord_res.data["order_number"], log.message_body)

        # Incoming webhook "STOP" automatically opts out customer & deduplicates replay
        self.client.credentials()
        stop_payload = {
            "entry": [
                {
                    "changes": [
                        {
                            "value": {
                                "messages": [
                                    {
                                        "id": "wamid.STOP01",
                                        "from": "2348077778888",
                                        "text": {"body": "STOP"},
                                    }
                                ]
                            }
                        }
                    ]
                }
            ]
        }
        r1 = self.client.post("/api/v1/webhooks/whatsapp/", stop_payload, format="json")
        self.assertEqual(r1.status_code, status.HTTP_200_OK)
        self.assertEqual(r1.data["opt_outs_processed"], 1)

        r2 = self.client.post("/api/v1/webhooks/whatsapp/", stop_payload, format="json")
        self.assertEqual(r2.data["duplicates_ignored"], 1)

        cust = Customer.objects.get(phone__endswith="8077778888")
        self.assertFalse(cust.whatsapp_opt_in)
        self.assertFalse(cust.marketing_opt_in)

        # Disconnect clears encrypted token & marks DISCONNECTED
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {self.owner_token}")
        disc = self.client.post("/api/v1/integrations/disconnect/")
        self.assertEqual(disc.status_code, status.HTTP_200_OK)
        self.assertEqual(disc.data["status"], "DISCONNECTED")
