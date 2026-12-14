import { EuroMail } from "@euromail-net/sdk";
const {
  EUROMAIL_API_KEY: apiKey,
  FROM: from,
  TO: to,
  ORDER_ID: order,
} = process.env;
if (!apiKey || !from || !to || !order)
  throw Error(
    "Set EUROMAIL_API_KEY, FROM, TO and ORDER_ID. This example sends mail.",
  );
const mail = new EuroMail({ apiKey });
const sent = await mail.send(
  {
    from,
    to,
    subject: "Order " + order,
    text: "We received your order.",
    sensitive: true,
  },
  { idempotencyKey: "order-" + order },
);
console.log(sent.id, (await mail.get(sent.id)).status);
