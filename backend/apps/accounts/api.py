from django.middleware.csrf import get_token
from drf_spectacular.utils import extend_schema
from rest_framework import serializers, status
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.common.exceptions import BusinessError
from apps.permissions.services import user_codes

from . import services
from .models import UserSession


class MeSerializer(serializers.Serializer):
    id = serializers.IntegerField()
    mobile = serializers.CharField()
    full_name = serializers.CharField()
    kind = serializers.CharField()
    role = serializers.CharField(allow_null=True)
    role_name = serializers.CharField(allow_null=True)
    must_change_password = serializers.BooleanField()
    permissions = serializers.ListField(child=serializers.CharField())
    customer = serializers.DictField(allow_null=True)


class SessionSerializer(serializers.Serializer):
    user = MeSerializer(allow_null=True)


def me_payload(user):
    from apps.customers.selectors import customer_summary

    link = user.user_roles.select_related("role").first()
    return {
        "id": user.pk, "mobile": user.mobile, "full_name": user.full_name, "kind": user.kind,
        "role": link.role.code if link else None, "role_name": link.role.name if link else None,
        "must_change_password": user.must_change_password, "permissions": sorted(user_codes(user)),
        "customer": customer_summary(user),
    }


class LoginSerializer(serializers.Serializer):
    mobile = serializers.CharField(max_length=20)
    password = serializers.CharField(max_length=128, trim_whitespace=False)


class SessionView(APIView):
    """Current user, or null. Also hands out the CSRF cookie."""

    permission_classes = [AllowAny]

    @extend_schema(responses=SessionSerializer)
    def get(self, request):
        get_token(request)
        return Response({"user": me_payload(request.user) if request.user.is_authenticated else None})


class LoginView(APIView):
    permission_classes = [AllowAny]
    throttle_scope = "login"

    @extend_schema(request=LoginSerializer, responses=SessionSerializer)
    def post(self, request):
        data = LoginSerializer(data=request.data)
        data.is_valid(raise_exception=True)
        user = services.login_user(request, **data.validated_data)
        return Response({"user": me_payload(user)})


class LogoutView(APIView):
    permission_classes = [AllowAny]

    @extend_schema(request=None, responses={204: None})
    def post(self, request):
        services.logout_user(request)
        return Response(status=status.HTTP_204_NO_CONTENT)


class ChangePasswordSerializer(serializers.Serializer):
    current_password = serializers.CharField(trim_whitespace=False)
    new_password = serializers.CharField(trim_whitespace=False)


class ChangePasswordView(APIView):
    permission_classes = [IsAuthenticated]
    throttle_scope = "login"

    @extend_schema(request=ChangePasswordSerializer, responses=SessionSerializer)
    def post(self, request):
        data = ChangePasswordSerializer(data=request.data)
        data.is_valid(raise_exception=True)
        if not request.user.check_password(data.validated_data["current_password"]):
            raise BusinessError("رمز فعلی درست نیست.", fields={"current_password": ["رمز فعلی درست نیست."]})
        services.set_password(request.user, data.validated_data["new_password"])
        services.start_session(request, request.user)
        return Response({"user": me_payload(request.user)})


class ResetRequestSerializer(serializers.Serializer):
    mobile = serializers.CharField(max_length=20)


class ResetConfirmSerializer(ResetRequestSerializer):
    code = serializers.CharField(max_length=10)
    new_password = serializers.CharField(trim_whitespace=False)


class PasswordResetRequestView(APIView):
    permission_classes = [AllowAny]
    throttle_scope = "otp"

    @extend_schema(request=ResetRequestSerializer, responses={202: None})
    def post(self, request):
        data = ResetRequestSerializer(data=request.data)
        data.is_valid(raise_exception=True)
        services.request_reset_code(data.validated_data["mobile"])
        return Response({"message": "اگر این شماره در سامانه ثبت باشد، کد بازیابی پیامک می‌شود."}, status=202)


class PasswordResetConfirmView(APIView):
    permission_classes = [AllowAny]
    throttle_scope = "login"

    @extend_schema(request=ResetConfirmSerializer, responses={200: None})
    def post(self, request):
        data = ResetConfirmSerializer(data=request.data)
        data.is_valid(raise_exception=True)
        v = data.validated_data
        from apps.common.text import ascii_digits

        services.reset_password(v["mobile"], ascii_digits(v["code"]), v["new_password"])
        return Response({"message": "رمز عبور تغییر کرد. اکنون وارد شوید."})


class UserSessionSerializer(serializers.ModelSerializer):
    current = serializers.SerializerMethodField()

    class Meta:
        model = UserSession
        fields = ["id", "ip_address", "user_agent", "created_at", "current"]

    def get_current(self, obj) -> bool:
        return obj.session_key == self.context["request"].session.session_key


class MySessionsView(APIView):
    permission_classes = [IsAuthenticated]

    @extend_schema(responses=UserSessionSerializer(many=True))
    def get(self, request):
        return Response(UserSessionSerializer(request.user.sessions.all()[:50], many=True, context={"request": request}).data)

    @extend_schema(request=None, responses={204: None})
    def delete(self, request):
        services.close_sessions(request.user, request.session.session_key)
        return Response(status=204)
