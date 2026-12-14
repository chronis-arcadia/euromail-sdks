"""EuroMail server-side clients. Sending and management credentials are distinct."""
from __future__ import annotations

import asyncio
import base64
import hashlib
import hmac
import http.client
import json
import re
import time
from typing import Any, Mapping, TypedDict
from urllib.parse import urlencode, urlsplit


Message = TypedDict("Message", {
    "from": str, "subject": str, "to": str | list[str], "cc": str | list[str],
    "bcc": str | list[str], "reply_to": str | list[str], "html": str,
    "text": str, "attachments": list[dict[str, Any]], "template": dict[str, Any],
    "scheduled_at": str, "headers": dict[str, str], "tags": list[dict[str, str]],
}, total=False)


class Receipt(TypedDict):
    id: str


class EuroMailError(Exception):
    def __init__(self, status: int, code: str, retry_after: str | None = None):
        self.status, self.code, self.retry_after = status, code, retry_after
        super().__init__(f"EuroMail {status} ({code})")


def verify_webhook(raw: bytes, headers: Mapping[str, str], secret: str) -> dict:
    h = {k.lower(): v for k, v in headers.items()}
    stamp = h.get("x-euromail-timestamp", "")
    if not re.fullmatch(r"[0-9]{1,12}", stamp) or abs(time.time() - int(stamp)) > 300:
        raise ValueError("Invalid timestamp")
    digest = hmac.new(secret.encode(), stamp.encode() + b"." + raw, hashlib.sha256)
    if not secret or not hmac.compare_digest("v1=" + digest.hexdigest(), h.get("x-euromail-signature", "")):
        raise ValueError("Invalid signature")
    event = json.loads(raw)
    if not all(k in event for k in ("id", "data", "type", "occurred_at")) or event["id"] != h.get("x-euromail-event", event["id"]):
        raise ValueError("Invalid event")
    return event


def _id(value: str) -> str:
    if not re.fullmatch(r"[a-zA-Z0-9_-]{1,100}", value):
        raise ValueError("Invalid identifier")
    return value


def attachment(filename: str, content: bytes, **options) -> dict:
    return dict(options, filename=filename, content=base64.b64encode(content).decode("ascii"))


class Client:
    def __init__(self, api_key=None, automation_key=None, *, timeout=30,
                 base_url="https://api.euromail.net", management_url="https://app.euromail.net"):
        self._keys = (api_key, automation_key)
        self._urls = (base_url, management_url)
        self.timeout = timeout

    def _request(self, path, body=None, *, method=None, key=None, binary=False):
        management = path.startswith("/api/management/")
        origin = urlsplit(self._urls[management])
        if (origin.path not in ("", "/") or origin.username or origin.password or origin.query or
                origin.fragment or not origin.hostname or not (origin.scheme == "https" or
                (origin.scheme == "http" and origin.hostname in ("127.0.0.1", "localhost", "::1")))):
            raise ValueError("Use HTTPS or a loopback test server")
        token = self._keys[management or path.startswith(("/v1/templates", "/v1/inbound"))]
        if not token:
            raise EuroMailError(401, "missing_key")
        headers = {"Authorization": "Bearer " + token, "Content-Type": "application/json"}
        if key:
            headers["Idempotency-Key"] = key
        transport = http.client.HTTPSConnection if origin.scheme == "https" else http.client.HTTPConnection
        conn = transport(origin.hostname, origin.port, timeout=self.timeout)
        try:
            conn.request(method or ("GET" if body is None else "POST"), path,
                         None if body is None else json.dumps(body).encode(), headers)
            response = conn.getresponse()
            raw = response.read()
            if not 200 <= response.status < 300:
                try:
                    code = json.loads(raw)["name"]
                except (ValueError, KeyError, TypeError):
                    code = "http_error"
                raise EuroMailError(response.status, code, response.getheader("Retry-After"))
            return raw if binary else json.loads(raw)
        finally:
            conn.close()

    def connection(self):
        return self._request("/connection")

    def send(self, message: Message | dict, idempotency_key: str | None = None) -> Receipt:
        return self._request("/emails", message, key=idempotency_key)

    def batch(self, messages: list[dict], idempotency_key=None):
        return self._request("/emails/batch", messages, key=idempotency_key)

    def schedule(self, message: dict, at: str, idempotency_key=None) -> Receipt:
        return self.send(dict(message, scheduled_at=at), idempotency_key)

    def list(self, **query):
        return self._request("/emails?" + urlencode(query))

    def get(self, message_id: str):
        return self._request("/emails/" + _id(message_id))

    def update(self, message_id: str, **changes):
        return self._request("/emails/" + _id(message_id), changes, method="PATCH")

    def cancel(self, message_id: str):
        return self._request("/emails/" + _id(message_id) + "/cancel", {})

    def usage(self):
        return self._request("/v1/usage")

    def metrics(self):
        return self._request("/v1/metrics")

    def simulate(self, outcome):
        return self._request("/v1/simulate", {"outcome": outcome})

    def templates(self, slug="", operation="", body=None, **query):
        path = "/v1/templates" + ("/" + _id(slug) if slug else "")
        if operation:
            path += "/" + _id(operation)
        return self._request(path + ("?" + urlencode(query) if query else ""), body)

    def inbound(self, mailbox_id: str, message_id: str, index: int | None = None):
        path = "/v1/inbound/" + _id(mailbox_id) + "/" + _id(message_id)
        if index is not None:
            if index < 0:
                raise ValueError("Negative attachment index")
            return self._request(path + "/attachments/" + str(int(index)), binary=True)
        return self._request(path)

    def manage(self, operation: str, **inputs):
        return self._request("/api/management/" + _id(operation), inputs)["result"]

    def reply(self, project_id, mailbox_id, message_id, text, request_id, *, confirm):
        return self.manage("reply_mailbox_message", projectId=project_id, mailboxId=mailbox_id,
                           messageId=message_id, text=text, requestId=request_id, confirm=confirm)


class AsyncClient:
    def __init__(self, *args, **kwargs):
        self._client = Client(*args, **kwargs)

    async def connection(self, *args, **kwargs):
        return await asyncio.to_thread(self._client.connection, *args, **kwargs)

    async def send(self, *args, **kwargs):
        return await asyncio.to_thread(self._client.send, *args, **kwargs)

    async def batch(self, *args, **kwargs):
        return await asyncio.to_thread(self._client.batch, *args, **kwargs)

    async def schedule(self, *args, **kwargs):
        return await asyncio.to_thread(self._client.schedule, *args, **kwargs)

    async def list(self, *args, **kwargs):
        return await asyncio.to_thread(self._client.list, *args, **kwargs)

    async def get(self, *args, **kwargs):
        return await asyncio.to_thread(self._client.get, *args, **kwargs)

    async def update(self, *args, **kwargs):
        return await asyncio.to_thread(self._client.update, *args, **kwargs)

    async def cancel(self, *args, **kwargs):
        return await asyncio.to_thread(self._client.cancel, *args, **kwargs)

    async def usage(self, *args, **kwargs):
        return await asyncio.to_thread(self._client.usage, *args, **kwargs)

    async def metrics(self, *args, **kwargs):
        return await asyncio.to_thread(self._client.metrics, *args, **kwargs)

    async def simulate(self, *args, **kwargs):
        return await asyncio.to_thread(self._client.simulate, *args, **kwargs)

    async def templates(self, *args, **kwargs):
        return await asyncio.to_thread(self._client.templates, *args, **kwargs)

    async def inbound(self, *args, **kwargs):
        return await asyncio.to_thread(self._client.inbound, *args, **kwargs)

    async def manage(self, *args, **kwargs):
        return await asyncio.to_thread(self._client.manage, *args, **kwargs)

    async def reply(self, *args, **kwargs):
        return await asyncio.to_thread(self._client.reply, *args, **kwargs)
