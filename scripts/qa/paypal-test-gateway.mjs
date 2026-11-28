if (
  process.env.PAYPAL_BROWSER_QA !== "1" ||
  new URL(process.env.DATABASE_URL).pathname !== "/hamloprod_rf_payment_test" ||
  !["sandbox", "live"].includes(process.env.PAYPAL_MODE) ||
  process.env.PAYPAL_CLIENT_ID !== "qa-client"
)
  throw Error(
    "PayPal QA gateway requires the isolated database, fixture client and explicit mode",
  );
// Isolated QA only. Never included in a deployment. All PayPal/mail calls are intercepted.
import { createHash } from "node:crypto";
const original = globalThis.fetch;
const orders = new Map();
globalThis.fetch = async function (input, init = {}) {
  const url = new URL(
    typeof input === "string" ? input : input.url || String(input),
  );
  if (url.hostname === "api.resend.com")
    return Response.json({
      id:
        "fixture-mail-" +
        createHash("sha256")
          .update(String(init.body))
          .digest("hex")
          .slice(0, 10),
    });
  if (["api-m.paypal.com", "api-m.sandbox.paypal.com"].includes(url.hostname)) {
    if (url.pathname === "/v1/oauth2/token")
      return Response.json({ access_token: "qa-token", expires_in: 3600 });
    if (url.pathname === "/v1/notifications/verify-webhook-signature")
      return Response.json({
        verification_status:
          JSON.parse(init.body).transmission_sig === "fixture-valid"
            ? "SUCCESS"
            : "FAILURE",
      });
    if (url.pathname === "/v2/checkout/orders" && init.method === "POST") {
      const data = JSON.parse(init.body);
      const id = createHash("sha256")
        .update(data.purchase_units[0].custom_id)
        .digest("hex")
        .slice(0, 17)
        .toUpperCase();
      if (!orders.has(id))
        orders.set(id, {
          id,
          intent: "CAPTURE",
          status: "APPROVED",
          purchase_units: data.purchase_units,
        });
      return Response.json({
        ...orders.get(id),
        links: [
          {
            rel: "payer-action",
            href: `https://${process.env.PAYPAL_MODE === "live" ? "www.paypal.com" : "www.sandbox.paypal.com"}/checkoutnow?token=${id}`,
          },
        ],
      });
    }
    const match = url.pathname.match(
      /^\/v2\/checkout\/orders\/([A-Z0-9]+)(\/capture)?$/,
    );
    if (match && orders.has(match[1])) {
      const order = orders.get(match[1]);
      if (match[2]) {
        order.status = "COMPLETED";
        order.purchase_units[0].payments = {
          captures: [
            {
              id: "C" + order.id,
              status: "COMPLETED",
              final_capture: true,
              amount: order.purchase_units[0].amount,
            },
          ],
        };
      }
      return Response.json(order);
    }
    return Response.json({ error: "QA fixture absent" }, { status: 404 });
  }
  return original(input, init);
};
