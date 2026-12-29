from django.contrib.auth.base_user import AbstractBaseUser, BaseUserManager
from django.db import models

from apps.common.models import TimeStampedModel
from apps.common.text import normalize_mobile


class UserManager(BaseUserManager):
    def get_by_natural_key(self, username):
        return self.get(mobile=normalize_mobile(username))

    def create_user(self, mobile, password=None, **extra):
        user = self.model(mobile=normalize_mobile(mobile), **extra)
        user.set_password(password)
        user.save(using=self._db)
        return user


class User(AbstractBaseUser, TimeStampedModel):
    class Kind(models.TextChoices):
        STAFF = "staff", "کارمند"
        CUSTOMER = "customer", "مشتری"

    mobile = models.CharField("موبایل", max_length=11, unique=True)
    full_name = models.CharField("نام و نام خانوادگی", max_length=120)
    email = models.EmailField(blank=True)
    kind = models.CharField(max_length=10, choices=Kind.choices, default=Kind.CUSTOMER, db_index=True)
    is_active = models.BooleanField(default=True)
    must_change_password = models.BooleanField(default=False)

    objects = UserManager()
    USERNAME_FIELD = "mobile"
    REQUIRED_FIELDS = ["full_name"]

    class Meta:
        ordering = ["-id"]

    def __str__(self):
        return f"{self.full_name} ({self.mobile})"


class UserSession(models.Model):
    """Lets users see and close their open sessions."""

    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name="sessions")
    session_key = models.CharField(max_length=40, unique=True)
    ip_address = models.GenericIPAddressField(null=True)
    user_agent = models.CharField(max_length=250, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-id"]

    def __str__(self):
        return f"{self.user_id} {self.created_at}"


class PasswordResetCode(models.Model):
    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name="reset_codes")
    code_hash = models.CharField(max_length=128)
    attempts = models.PositiveSmallIntegerField(default=0)
    expires_at = models.DateTimeField()
    used_at = models.DateTimeField(null=True)
    created_at = models.DateTimeField(auto_now_add=True)

    def __str__(self):
        return f"reset {self.user_id}"
