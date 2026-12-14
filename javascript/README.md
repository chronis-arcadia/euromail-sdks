# EuroMail JavaScript and TypeScript SDK

The official [EuroMail.net](https://euromail.net) SDK for Node.js 20.3 and later. Send transactional email, schedule messages, verify webhooks and access authorized Inbox messages. Includes a CLI and TypeScript declarations. The package uses ES modules and has no runtime dependencies.

[SDK guide](https://euromail.net/docs/sdk) · [Sending API](https://euromail.net/docs/sending) · [Webhooks](https://euromail.net/docs/webhooks) · [Source on GitHub](https://github.com/chronis-arcadia/euromail-sdks/tree/main/javascript) · [Issues](https://github.com/chronis-arcadia/euromail-sdks/issues)

## Install

```sh
npm install @euromail-net/sdk
```

## Send a message

Set `EUROMAIL_API_KEY` on the server, replace the example addresses and use a sender on a verified domain. Add `EUROMAIL_AUTOMATION_TOKEN` only for management, templates or Inbox access.

```ts
import { EuroMail, EuroMailError } from "@euromail-net/sdk";
const mail = new EuroMail({
  apiKey: process.env.EUROMAIL_API_KEY,
  automationKey: process.env.EUROMAIL_AUTOMATION_TOKEN
});
const from = "receipts@mail.example.com";
const to = "customer@example.net";
const receipt = { from, to, subject: "Receipt", text: "Thanks for your order." };
try {
  const { id } = await mail.send(receipt, { idempotencyKey: "order-243" });
  console.log((await mail.get(id)).last_event);
} catch (error) {
  if (error instanceof EuroMailError) console.error(error.status, error.code, error.retryAfter);
  throw error;
}
```

The returned ID confirms queue admission. Check the status or use a webhook to confirm delivery. The API origin defaults to https://api.euromail.net. Set `baseUrl` to a trusted HTTPS origin or loopback for tests. Redirects are rejected. Requests default to 30 seconds. Configure `timeoutMs` or pass an abort signal in send options. Network and abort errors propagate. HTTP errors use `EuroMailError`. No automatic retries. Reuse the same key and request for a retry within 24 hours. Batch keys allow up to 250 printable ASCII characters, single keys up to 256.

## Sending

```ts
const scheduled_at = new Date(Date.now() + 60_000).toISOString();
const { data } = await mail.batch([{ ...receipt, scheduled_at }, { ...receipt, to: "second@example.net" }],
  { idempotencyKey: "orders-batch-12" });
const status = await mail.statuses(data.map(row => row.id));
const connection = await mail.connection();
await mail.send({ ...receipt, sensitive: true, attachments: [
  { filename: "receipt.txt", content: Buffer.from("Paid"), content_type: "text/plain" }
]}, { idempotencyKey: "receipt-243" });
```

Schedule up to 30 days ahead. Batches take 1–100 messages without attachments. A quota failure can leave earlier messages queued. Attachment content accepts base64 or bytes. See the [API limits](https://euromail.net/docs/sending). The existing Resend client with EuroMail’s base URL remains supported.

## Workspace templates

Create a credential with template management as a workspace administrator. Use a separate project Sending key for delivery. Save creates a draft each time. Publish only the reviewed version.

```ts
const draft = await mail.templates.save("receipt", {
  name: "Receipt", subject: "Order {{number}}", text: "Thanks, {{name}}."
});
const variables = { number: 243, name: "Alex" };
const preview = await mail.templates.preview(draft.id, draft.version, variables);
// Test requires a project credential with Sending enabled and this recipient allowlisted.
await mail.templates.test(draft.id, { version: draft.version, variables, from, to,
  requestId: crypto.randomUUID(), confirm: true });
await mail.templates.publish(draft.id, draft.version);
await mail.send({ from, to, template: { id: draft.id, version: draft.version, variables } },
  { idempotencyKey: "order-template-243" });
const version = await mail.templates.get(draft.id, draft.version);
let cursor: string | undefined;
do {
  const page = await mail.templates.list({ limit: 25, cursor });
  for (const row of page.data) console.log(row.id, row.live_version);
  cursor = page.next_cursor ?? undefined;
} while (cursor);
```

## Webhooks and Inbox

Run the included `examples/receiver.mjs` example behind an HTTPS reverse proxy that forwards the original bytes and headers. Use the signing secret from Developers → Webhooks. `verifyWebhook(rawBytes, headers, secret)` authenticates the exact body with a five-minute clock window. Deduplicate using the signed event ID. Acknowledge after durable acceptance and fetch sensitive data separately with a project automation credential with Inbox access. Treat all retrieved HTML and files as untrusted. The [event guide](https://euromail.net/docs/webhooks) describes retry behavior.

Open and click tracking are optional. Set `tracking: { opens: false, clicks: false }` to opt out or `sensitive: true` to suppress both. Use positive overrides only when configured in Developers and appropriate for the recipient. Observations can be automated. See [tracking](https://euromail.net/docs/tracking).

## CLI and management

Run `npx --no-install euromail help` from the project where you installed the package. Set EUROMAIL_API_KEY for check, status, list, usage, metrics, scheduled and simulate. For a deliberate live test set EUROMAIL_FROM, EUROMAIL_TO and a stable EUROMAIL_REQUEST_ID then run `euromail test --confirm`. Use EUROMAIL_AUTOMATION_TOKEN for domains, dns, verify, templates and webhooks. Add --json for scripting. The client never follows redirects or retries automatically. Use retry-after on throttling, retain the same key for an ambiguous send and inspect the timeline before retrying.

Use list({status:"scheduled"}), update(id,{scheduled_at}), cancel(id), usage(), metrics() and simulate("bounce"). The manage method targets the scoped application endpoint. Set managementUrl explicitly for a local fixture. Webhook changes require project-admin and key management access, confirmation and explicit one-time disclosure for creation or rotation. The API key alone cannot call these operations.

## License

MIT · Copyright (c) 2026 Arcaniz LLC. Applies to this SDK and its bundled CLI and examples only.
