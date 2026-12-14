# EuroMail for Python

The official [EuroMail.net](https://euromail.net) SDK for Python 3.10 and later. Send transactional email, check delivery, manage templates and read authorized Inbox messages. Both the synchronous and asynchronous clients use the standard library.

[SDK guide](https://euromail.net/docs/sdk) · [Sending API](https://euromail.net/docs/sending) · [Webhooks](https://euromail.net/docs/webhooks) · [Source on GitHub](https://github.com/chronis-arcadia/euromail-sdks/tree/main/python) · [Issues](https://github.com/chronis-arcadia/euromail-sdks/issues)

## Install

```sh
python -m pip install euromail-sdk
```

Import `euromail_sdk` in Python. The distribution name uses a hyphen and the import uses an underscore.

## Send a message

Set `EUROMAIL_API_KEY` on your server. Replace both example addresses and use a sender on your verified domain.

```python
import os
from euromail_sdk import Client

mail = Client(api_key=os.environ["EUROMAIL_API_KEY"])
receipt = mail.send(
    {
        "from": "orders@mail.example.com",
        "to": "customer@example.org",
        "subject": "Order received",
        "text": "Thank you for your order.",
    },
    idempotency_key="order-72",
)
print(mail.get(receipt["id"])["status"])
```

The returned ID confirms queue admission. Check the status or use a webhook to confirm delivery. Requests have a 30-second socket timeout by default. The client never retries automatically. If a response is lost, reuse the same request and idempotency key within 24 hours.

## Use asyncio

```python
import asyncio
import os
from euromail_sdk import AsyncClient

async def main():
    mail = AsyncClient(api_key=os.environ["EUROMAIL_API_KEY"])
    print(await mail.usage())

asyncio.run(main())
```

The asynchronous client uses the event loop's thread executor. Cancelling a coroutine cannot retract a submitted request.

## Credentials and webhooks

Pass a separate `automation_key` for templates, Inbox and management operations. Keep keys on your server. Pass the original body bytes, HTTP headers and signing secret to `verify_webhook` and deduplicate by the returned event ID. Treat incoming content as untrusted.

## License

MIT · Copyright (c) 2026 Arcaniz LLC. Applies to this SDK only.
