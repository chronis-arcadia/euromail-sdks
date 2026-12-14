import asyncio
import hashlib
import hmac
import time
import unittest
from unittest.mock import patch

from euromail_sdk import AsyncClient, Client, attachment, verify_webhook


class Contract(unittest.TestCase):
    def test_credentials_and_paths(self):
        c = Client("send", "admin")
        with patch.object(c, "_request", return_value={"id": "a"}) as request:
            c.schedule({"subject": "Test"}, "2030-01-01T00:00:00Z", "request")
            self.assertEqual(request.call_args.kwargs["key"], "request")
            c.update("a", subject="New")
            self.assertEqual(request.call_args.kwargs["method"], "PATCH")
        self.assertEqual(attachment("file.pdf", b"abc")["content"], "YWJj")
        with self.assertRaises(ValueError):
            c.get("../templates")

    def test_async(self):
        with patch.object(Client, "get", return_value={"status": "queued"}):
            self.assertEqual(asyncio.run(AsyncClient("key").get("a"))["status"], "queued")

    def test_signature(self):
        raw = b'{"id":"a","type":"delivered","occurred_at":"now","data":{}}'
        stamp = str(int(time.time()))
        sig = hmac.new(b"key", stamp.encode()+b"."+raw, hashlib.sha256).hexdigest()
        headers = {"X-EuroMail-Timestamp": stamp, "X-EuroMail-Signature": "v1="+sig}
        self.assertEqual(verify_webhook(raw, headers, "key")["id"], "a")
        with self.assertRaises(ValueError):
            verify_webhook(raw+b" ", headers, "key")
