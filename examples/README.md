# EuroMail examples

Start with the [connection check](../README.md#check-your-connection) or simulate an event. Both make API requests without sending email.

## Simulate a delivery delay

After installing the JavaScript SDK in your project, set `EUROMAIL_API_KEY` in the server environment and run the CLI from that project.

```sh
npx --no-install euromail simulate delayed --json
```

With the Python SDK installed, the same simulation is available through the async client.

```python
import asyncio
import os
from euromail_sdk import AsyncClient

async def main():
    mail = AsyncClient(api_key=os.environ["EUROMAIL_API_KEY"])
    result = await mail.simulate("delayed")
    print(result["events"])

asyncio.run(main())
```

## Send an order confirmation

**Each send example submits a real message.** Use a verified sender and a recipient you control. Choose one example for a given order. Both use the same idempotency key format.

| Environment variable | Value |
| --- | --- |
| `EUROMAIL_API_KEY` | Project sending key |
| `FROM` | Address on your verified domain |
| `TO` | Inbox you want to check |
| `ORDER_ID` | Unique order identifier, stable across retries |

Run from the root of this checkout.

- [JavaScript](../javascript/examples/send.mjs) · Build the client with `npm --prefix javascript ci` and `npm --prefix javascript run build`, then run `node javascript/examples/send.mjs`.
- [Python](send.py) · Install with `python -m pip install ./python` in a virtual environment, then run `python examples/send.py`.

The examples print the message ID and current status. A message may still be queued when the status request completes.

## Receive signed webhooks

The [Node.js receiver](../javascript/examples/receiver.mjs) verifies the signature over the original request body. Build the JavaScript client first. Set `EUROMAIL_WEBHOOK_SECRET` to the endpoint's signing secret. For inbound message retrieval, also set `EUROMAIL_AUTOMATION_TOKEN` with Inbox access.

Run `node javascript/examples/receiver.mjs`. The receiver listens on `127.0.0.1:8787/mail-events`. Preserve the raw body and signature headers when forwarding requests. Replace the example's in-memory event cache with durable deduplication before deploying.

See the [webhook guide](https://euromail.net/docs/webhooks) for event types and retries.
