from django.contrib.auth import get_user_model
from django.db import transaction
from rest_framework import serializers
from rest_framework_simplejwt.serializers import TokenObtainPairSerializer
from businesses.models import Business, BusinessMembership
from core.permissions import get_membership_permissions, is_platform_super_admin
from storefronts.models import StorefrontConfig
from subscriptions.models import BusinessSubscription, SubscriptionPlan

User = get_user_model()


class UserSerializer(serializers.ModelSerializer):
    full_name = serializers.SerializerMethodField()
    is_platform_admin = serializers.SerializerMethodField()
    businesses = serializers.SerializerMethodField()

    class Meta:
        model = User
        fields = [
            "id",
            "email",
            "username",
            "first_name",
            "last_name",
            "full_name",
            "role",
            "is_platform_admin",
            "phone",
            "avatar_url",
            "is_active",
            "is_verified",
            "businesses",
            "created_at",
        ]
        read_only_fields = ["id", "is_platform_admin", "created_at"]

    def get_full_name(self, obj):
        name = f"{obj.first_name} {obj.last_name}".strip()
        return name or obj.username or obj.email

    def get_is_platform_admin(self, obj):
        return is_platform_super_admin(obj)

    def get_businesses(self, obj):
        memberships = obj.business_memberships.filter(is_active=True).select_related(
            "business"
        )
        return [
            {
                "id": str(m.business.id),
                "name": m.business.name,
                "slug": m.business.slug,
                "role": m.role,
                "currency": m.business.currency,
                "timezone": m.business.timezone,
                "onboarding_completed": m.business.onboarding_completed,
                "permissions": get_membership_permissions(m.role),
            }
            for m in memberships
        ]


class OrderFlowTokenObtainPairSerializer(TokenObtainPairSerializer):
    @classmethod
    def get_token(cls, user):
        token = super().get_token(user)
        token["email"] = user.email
        token["role"] = user.role
        token["is_platform_admin"] = is_platform_super_admin(user)
        membership = (
            user.business_memberships.filter(is_active=True)
            .select_related("business")
            .first()
        )
        token["business_id"] = str(membership.business.id) if membership else None
        token["business_role"] = membership.role if membership else None
        return token

    def validate(self, attrs):
        data = super().validate(attrs)
        data["user"] = UserSerializer(self.user).data
        return data


class RegisterSerializer(serializers.Serializer):
    email = serializers.EmailField()
    password = serializers.CharField(write_only=True, min_length=8)
    first_name = serializers.CharField(max_length=80, required=False, default="")
    last_name = serializers.CharField(max_length=80, required=False, default="")
    phone = serializers.CharField(max_length=32, required=False, default="")
    role = serializers.ChoiceField(
        choices=[User.Role.BUSINESS_OWNER, User.Role.CUSTOMER],
        default=User.Role.BUSINESS_OWNER,
    )
    business_name = serializers.CharField(max_length=160, required=False, allow_blank=True)
    currency = serializers.CharField(max_length=10, required=False, default="NGN")
    whatsapp_number = serializers.CharField(max_length=32, required=False, allow_blank=True)
    instagram_handle = serializers.CharField(max_length=80, required=False, allow_blank=True)

    def validate_email(self, value):
        if User.objects.filter(email__iexact=value).exists():
            raise serializers.ValidationError("An account with this email already exists.")
        return value.lower()

    def validate(self, attrs):
        if attrs.get("role") == User.Role.BUSINESS_OWNER and not attrs.get("business_name"):
            raise serializers.ValidationError(
                {"business_name": "Business name is required for seller accounts."}
            )
        return attrs

    @transaction.atomic
    def create(self, validated_data):
        email = validated_data["email"]
        base_username = email.split("@")[0][:24]
        username = base_username
        counter = 1
        while User.objects.filter(username=username).exists():
            username = f"{base_username}{counter}"
            counter += 1

        user = User.objects.create_user(
            username=username,
            email=email,
            password=validated_data["password"],
            first_name=validated_data.get("first_name", ""),
            last_name=validated_data.get("last_name", ""),
            phone=validated_data.get("phone", ""),
            role=validated_data.get("role", User.Role.BUSINESS_OWNER),
        )

        if user.role == User.Role.BUSINESS_OWNER:
            business = Business.objects.create(
                owner=user,
                name=validated_data["business_name"],
                email=email,
                phone=validated_data.get("phone", ""),
                currency=(validated_data.get("currency") or "NGN").upper(),
                whatsapp_number=validated_data.get("whatsapp_number", ""),
                instagram_handle=validated_data.get("instagram_handle", ""),
            )
            BusinessMembership.objects.create(
                business=business, user=user, role=BusinessMembership.Role.OWNER
            )
            StorefrontConfig.objects.create(business=business)
            starter_plan, _ = SubscriptionPlan.objects.get_or_create(
                slug="starter",
                defaults={
                    "name": "Starter",
                    "description": "Essential tools for growing Nigerian social media sellers.",
                    "price_monthly": 5000,
                    "max_products": 50,
                    "max_orders_per_month": 200,
                    "max_staff": 2,
                },
            )
            BusinessSubscription.objects.create(
                business=business,
                plan=starter_plan,
                status=BusinessSubscription.Status.TRIAL,
            )

        return user
