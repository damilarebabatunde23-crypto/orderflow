from urllib.parse import parse_qs
from channels.db import database_sync_to_async
from channels.generic.websocket import AsyncJsonWebsocketConsumer
from django.contrib.auth import get_user_model
from rest_framework_simplejwt.tokens import AccessToken

User = get_user_model()


@database_sync_to_async
def _resolve_user_from_token(token_str: str):
    try:
        token = AccessToken(token_str)
        return User.objects.filter(id=token["user_id"], is_active=True).first()
    except Exception:
        return None


class NotificationConsumer(AsyncJsonWebsocketConsumer):
    async def connect(self):
        query = parse_qs(self.scope.get("query_string", b"").decode("utf-8"))
        token_list = query.get("token") or []
        if not token_list:
            await self.close(code=4401)
            return

        user = await _resolve_user_from_token(token_list[0])
        if not user:
            await self.close(code=4401)
            return

        self.user = user
        self.group_name = f"user_{user.id}"
        await self.channel_layer.group_add(self.group_name, self.channel_name)
        await self.accept()

    async def disconnect(self, close_code):
        if hasattr(self, "group_name"):
            await self.channel_layer.group_discard(self.group_name, self.channel_name)

    async def notification_event(self, event):
        await self.send_json(event["payload"])
