"""Submit one real order confirmation to an inbox you control."""
import os

from euromail_sdk import Client


def main():
    required = ("EUROMAIL_API_KEY", "FROM", "TO", "ORDER_ID")
    missing = [key for key in required if not os.environ.get(key)]
    if missing:
        raise SystemExit("Set " + ", ".join(missing) + " before sending a real email.")

    mail = Client(api_key=os.environ["EUROMAIL_API_KEY"])
    order = os.environ["ORDER_ID"]
    receipt = mail.send(
        {
            "from": os.environ["FROM"],
            "to": os.environ["TO"],
            "subject": f"Order {order}",
            "text": "We received your order.",
            "sensitive": True,
        },
        idempotency_key=f"order-{order}",
    )
    message_id = receipt["id"]
    print(message_id, mail.get(message_id)["status"])


if __name__ == "__main__":
    main()
