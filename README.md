# EuroMail SDKs

This is the official source for the [EuroMail.net](https://euromail.net) server SDKs and CLI. Send transactional email, schedule messages, check delivery and verify signed webhooks. Both SDKs use their runtime's standard library and have no runtime dependencies.

[Developer guide](https://euromail.net/docs/sdk) · [API reference](https://euromail.net/docs/sending) · [Examples](examples/README.md) · [Contributing](CONTRIBUTING.md) · [Releases](RELEASING.md)

## Choose your SDK

| Client | Package | Install |
| --- | --- | --- |
| [JavaScript and TypeScript](javascript/README.md) · Node.js 20.3+ | [@euromail-net/sdk](https://www.npmjs.com/package/@euromail-net/sdk) | `npm install @euromail-net/sdk` |
| [Python](python/README.md) · Python 3.10+ | [euromail-sdk](https://pypi.org/project/euromail-sdk/) | `python -m pip install euromail-sdk` |

The Node.js package includes TypeScript declarations and the `euromail` CLI. Python includes `Client` and `AsyncClient`. Import the Python package as `euromail_sdk`.

## Check your connection

Create a project sending key in [EuroMail](https://app.euromail.net) and set `EUROMAIL_API_KEY` in your server environment. These examples check whether sending is configured without sending a message.

### JavaScript and TypeScript

```js
import { EuroMail } from "@euromail-net/sdk";

const mail = new EuroMail({ apiKey: process.env.EUROMAIL_API_KEY });
const connection = await mail.connection();
console.log(connection.sending_configured);
```

### Python

```python
import os
from euromail_sdk import Client

mail = Client(api_key=os.environ["EUROMAIL_API_KEY"])
connection = mail.connection()
print(connection["sending_configured"])
```

## Send and track an email

1. Verify a sending domain, then try the [Node.js](javascript/examples/send.mjs) or [Python](examples/send.py) order confirmation example.
2. Keep one idempotency key per business event. If a response is lost, retry the identical request with the same key within 24 hours.
3. Save the returned message ID. It confirms queue admission. Check the message status or consume [signed webhook events](https://euromail.net/docs/webhooks) to confirm delivery.

Use a separate automation credential for templates, Inbox and management operations. Keep credentials on your server and out of browser bundles, logs and issue reports.

## License

[MIT](LICENSE) · Copyright (c) 2026 Arcaniz LLC
