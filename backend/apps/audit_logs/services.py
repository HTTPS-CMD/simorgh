import ipaddress
import json

from django.core.serializers.json import DjangoJSONEncoder
from django.db.models import Model

from .middleware import client_ip, current_request
from .models import AuditLog

SENSITIVE = ("password", "secret", "token", "api_key", "code_hash", "encrypted")


def _clean(data):
    if isinstance(data, dict):
        return {k: "***" if any(s in str(k).lower() for s in SENSITIVE) else _clean(v) for k, v in data.items()}
    if isinstance(data, (list, tuple)):
        return [_clean(v) for v in data]
    return data


def snapshot(obj) -> dict:
    return {f.attname: getattr(obj, f.attname) for f in obj._meta.concrete_fields if f.name != "updated_at"}


def _json(data):
    return None if data is None else json.loads(json.dumps(_clean(data), cls=DjangoJSONEncoder, default=str))


def audit(action, obj=None, *, entity=None, entity_id="", old=None, new=None, summary="", user=None):
    request = current_request()
    if user is None and request is not None:
        candidate = getattr(request, "user", None)
        user = candidate if getattr(candidate, "is_authenticated", False) else None
    if isinstance(obj, Model):
        entity, entity_id = obj._meta.label, obj.pk
    if old and new:  # keep only what changed
        changed = {k for k in new if old.get(k) != new.get(k)}
        old = {k: v for k, v in old.items() if k in changed}
        new = {k: v for k, v in new.items() if k in changed}
    ip = client_ip(request)
    try:
        ip = str(ipaddress.ip_address(ip)) if ip else None
    except ValueError:
        ip = None
    entity = entity or "system"
    return AuditLog.objects.create(
        user=user, action=action, module=entity.split(".")[0], entity=entity, entity_id=str(entity_id),
        summary=summary[:300], old_value=_json(old), new_value=_json(new), ip_address=ip,
    )
