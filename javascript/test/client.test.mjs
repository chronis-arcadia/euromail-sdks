import { test } from "node:test";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { EuroMail, EuroMailError, verifyWebhook } from "../dist/index.js";

test("serializes binary attachments, scheduling, idempotency and scoped credentials", async () => {
  const seen = [];
  const mail = new EuroMail({
    apiKey: "sending",
    automationKey: "automation",
    fetch: async (url, options) => {
      seen.push({ url, options });
      if (url.endsWith("/attachments/0"))
        return new Response(new Uint8Array([5, 4]));
      return Response.json({ id: "message" });
    },
  });
  const scheduled_at = "2030-01-01T12:00:00Z";
  const message = {
    from: "a@example.com",
    to: "b@example.org",
    template: { id: "receipt" },
    scheduled_at,
  };
  const result = await mail.send(
    {
      ...message,
      attachments: [{ filename: "note.txt", content: Buffer.from("hello") }],
    },
    { idempotencyKey: "receipt-1" },
  );
  assert.equal(result.id, "message");
  const { url, options } = seen[0];
  assert.equal(url, "https://api.euromail.net/emails");
  assert.equal(options.headers.get("authorization"), "Bearer sending");
  assert.equal(options.headers.get("idempotency-key"), "receipt-1");
  assert.equal(options.redirect, "error");
  assert.deepEqual(JSON.parse(options.body), {
    ...message,
    attachments: [{ filename: "note.txt", content: "aGVsbG8=" }],
  });
  await mail.batch([message]);
  await mail.templates.list({ cursor: "receipt", limit: 5 });
  assert.ok(seen[1].url.endsWith("/emails/batch"));
  assert.ok(seen[2].url.endsWith("/v1/templates?cursor=receipt&limit=5"));
  assert.equal(
    seen[2].options.headers.get("authorization"),
    "Bearer automation",
  );
  assert.deepEqual(
    await mail.inbound.attachment("box", "message", 0),
    new Uint8Array([5, 4]),
  );
  assert.throws(() => mail.inbound.get("../emails", "message"), EuroMailError);
  assert.throws(() => new EuroMail({ baseUrl: "http://example.com" }));
});
test("errors preserve status, code, and throttling without retrying sends", async () => {
  const mail = new EuroMail({
    apiKey: "sample",
    fetch: async () =>
      Response.json(
        { name: "rate_limit_exceeded", message: "Busy" },
        { status: 429, headers: { "Retry-After": "30" } },
      ),
  });
  await assert.rejects(mail.get("abc"), {
    name: "EuroMailError",
    message: "Busy",
    status: 429,
    code: "rate_limit_exceeded",
    retryAfter: 30,
  });
  await assert.rejects(mail.templates.list(), {
    status: 401,
    code: "missing_key",
  });
});
test("HMAC checks raw bytes, freshness and the signed event identifier", () => {
  const event = {
    id: "abc",
    type: "accepted",
    occurred_at: "2026-12-12T00:00:00Z",
    data: { email_id: "123", project_id: "project" },
  };
  const raw = Buffer.from(JSON.stringify(event)),
    stamp = "1700000000",
    now = Number(stamp) * 1000;
  const signature =
    "v1=" +
    createHmac("sha256", "secret")
      .update(stamp + ".")
      .update(raw)
      .digest("hex");
  const h = {
    "X-EuroMail-Signature": signature,
    "X-EuroMail-Timestamp": stamp,
    "X-EuroMail-Event": "abc",
  };
  assert.deepEqual(verifyWebhook(raw, h, "secret", now), event);
  assert.throws(
    () => verifyWebhook(raw + " ", h, "secret", now),
    EuroMailError,
  );
  assert.throws(
    () => verifyWebhook(raw, h, "secret", now + 301000),
    EuroMailError,
  );
  assert.throws(
    () =>
      verifyWebhook(raw, { ...h, "X-EuroMail-Event": "other" }, "secret", now),
    EuroMailError,
  );
});
