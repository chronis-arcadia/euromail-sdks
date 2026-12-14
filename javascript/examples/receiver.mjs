import { createServer } from "node:http";
import { EuroMail, verifyWebhook } from "@euromail-net/sdk";
const secret = process.env.EUROMAIL_WEBHOOK_SECRET;
if (!secret) throw Error("Configure EUROMAIL_WEBHOOK_SECRET");
const mail = new EuroMail({
  automationKey: process.env.EUROMAIL_AUTOMATION_TOKEN,
});
// Demo only. Replace this process-local cache with a durable unique event ID
// in the same transaction as your application updates before using replicas.
const handled = new Set();
createServer(async (req, res) => {
  const finish = (status) => {
    res.writeHead(status);
    res.end();
  };
  if (req.method !== "POST" || req.url !== "/mail-events") return finish(404);
  const parts = [];
  let n = 0;
  for await (const part of req) {
    if ((n += part.length) > 512 * 1024) return finish(413);
    parts.push(part);
  }
  let event;
  try {
    event = verifyWebhook(
      Buffer.concat(parts),
      new Headers([
        ["x-euromail-signature", req.headers["x-euromail-signature"] ?? ""],
        ["x-euromail-event", req.headers["x-euromail-event"] ?? ""],
        ["x-euromail-timestamp", req.headers["x-euromail-timestamp"] ?? ""],
      ]),
      secret,
    );
  } catch {
    return finish(401);
  }
  if (event.test || handled.has(event.id)) return finish(204);
  try {
    if (event.type === "email.received") {
      const { mailbox_id, message_id } = event.data;
      const message = await mail.inbound.get(mailbox_id, message_id);
      console.log(event.id, event.type, message.attachment_count);
      // Fetch only needed attachments, e.g. await mail.inbound.attachment(mailbox_id,message_id,0).
    } else console.log(event.id, event.type);
    handled.add(event.id);
    if (handled.size > 10000) handled.delete(handled.values().next().value);
    finish(204);
  } catch {
    finish(503);
  }
}).listen(8787, "127.0.0.1");
