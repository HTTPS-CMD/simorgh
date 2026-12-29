from abc import ABC, abstractmethod

import requests

from apps.system_settings.services import get_setting


class SmsError(Exception):
    def __init__(self, message, retryable=False):
        super().__init__(message)
        self.retryable = retryable


class SmsProvider(ABC):
    name: str

    @abstractmethod
    def send(self, mobile: str, text: str, local_id: int) -> str:
        """Returns the provider's message id or raises SmsError. local_id lets the provider drop duplicates."""


class KavenegarProvider(SmsProvider):
    """https://kavenegar.com/rest.html - POST /v1/{API-KEY}/sms/send.json"""

    name = "kavenegar"
    base_url = "https://api.kavenegar.com/v1"
    # 409: the operator cannot answer now. 418 (no credit) and the rest need a person.
    retryable_statuses = {409}

    def __init__(self, api_key, sender):
        self.api_key, self.sender = api_key, sender

    def send(self, mobile, text, local_id):
        data = {"receptor": mobile, "message": text, "localid": local_id}
        if self.sender:
            data["sender"] = self.sender
        try:
            response = requests.post(f"{self.base_url}/{self.api_key}/sms/send.json", data=data, timeout=15)
            body = response.json()
            status = body["return"]["status"]
        except requests.ConnectionError as exc:
            # The exception text contains the URL and so the API key; never store it.
            raise SmsError("ارتباط با سرویس پیامک برقرار نشد.", retryable=True) from exc
        except requests.RequestException as exc:
            # A timeout may come after the message was accepted, so it is not repeated automatically.
            raise SmsError("پاسخی از سرویس پیامک دریافت نشد؛ وضعیت ارسال نامشخص است.") from exc
        except (ValueError, KeyError, TypeError) as exc:
            raise SmsError("پاسخ سرویس پیامک قابل خواندن نبود.") from exc
        if status != 200:
            raise SmsError(f"کاوه‌نگار ({status}): {body['return'].get('message', '')}"[:280], status in self.retryable_statuses)
        entries = body.get("entries") or []
        return str(entries[0].get("messageid", "")) if entries else ""


PROVIDERS = {"kavenegar": KavenegarProvider}


def get_provider() -> SmsProvider | None:
    key = get_setting("sms.api_key")
    if not get_setting("sms.enabled") or not key:
        return None
    return PROVIDERS[get_setting("sms.provider")](key, get_setting("sms.sender"))
