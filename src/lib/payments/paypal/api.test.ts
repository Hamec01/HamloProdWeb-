import test from "node:test";
import assert from "node:assert/strict";
import {
  amountMinor,
  confirmedCapture,
  validApprovalUrl,
  createPayPalOrder,
  verifyPayPalWebhook,
  type PayPalOrder,
} from "./api";
import { isPayPalReady } from "./config";
const expected = {
  id: "local-checkout",
  paypalOrderId: "PAYPALORDER1234567",
  amountMinor: 2000,
  currency: "USD",
};
const paid: PayPalOrder = {
  id: expected.paypalOrderId,
  status: "COMPLETED",
  intent: "CAPTURE",
  purchase_units: [
    {
      reference_id: expected.id,
      custom_id: expected.id,
      amount: { value: "20.00", currency_code: "USD" },
      payments: {
        captures: [
          {
            id: "CAPTURE1234567890",
            status: "COMPLETED",
            final_capture: true,
            amount: { value: "20.00", currency_code: "USD" },
          },
        ],
      },
    },
  ],
};
test("PayPal needs explicit enablement, credentials, matching mode and webhook", () => {
  const env = {
    PAID_CHECKOUT_ENABLED: "true",
    PAYPAL_CHECKOUT_ENABLED: "true",
    PAYPAL_CLIENT_ID: "fixture",
    PAYPAL_CLIENT_SECRET: "fixture",
    PAYPAL_WEBHOOK_ID: "fixture",
    PAYPAL_MODE: "sandbox",
  };
  assert.ok(isPayPalReady(env));
  for (const key of Object.keys(env))
    assert.equal(isPayPalReady({ ...env, [key]: "" }), false, key);
  assert.equal(isPayPalReady({ ...env, PAYPAL_MODE: "anything" }), false);
});
test("PayPal money uses exact decimal strings, not floating point approximations", () => {
  assert.equal(amountMinor("9.99"), 999);
  assert.equal(amountMinor("20.00"), 2000);
  for (const bad of [20, "20", "2e1", "20.001", "-20.00", "NaN", "0.2", null])
    assert.equal(amountMinor(bad), null);
});
test("PayPal approval links must belong to the selected environment", () => {
  assert.ok(
    validApprovalUrl("https://www.paypal.com/checkoutnow?token=ABC", "live"),
  );
  assert.ok(
    validApprovalUrl(
      "https://www.sandbox.paypal.com/checkoutnow?token=ABC",
      "sandbox",
    ),
  );
  for (const url of [
    "https://evil.test/checkoutnow",
    "https://www.paypal.com.evil.test/checkoutnow",
    "http://www.paypal.com/checkoutnow",
    "https://user@www.paypal.com/checkoutnow",
    "https://www.sandbox.paypal.com/checkoutnow",
  ])
    assert.equal(validApprovalUrl(url, "live"), false);
});
test("only a completed matching full capture proves payment; approval or pending does not", () => {
  assert.equal(confirmedCapture(paid, expected)?.id, "CAPTURE1234567890");
  for (const status of ["CREATED", "APPROVED", "PAYER_ACTION_REQUIRED"])
    assert.equal(confirmedCapture({ ...paid, status }, expected), null);
  const pending = structuredClone(paid);
  pending.purchase_units![0].payments!.captures![0].status = "PENDING";
  assert.equal(confirmedCapture(pending, expected), null);
  for (const mutate of [
    (v: PayPalOrder) => {
      v.id = "OTHERORDER";
    },
    (v: PayPalOrder) => {
      v.purchase_units![0].custom_id = "another buyer";
    },
    (v: PayPalOrder) => {
      v.purchase_units![0].amount!.value = "0.01";
    },
    (v: PayPalOrder) => {
      v.purchase_units![0].payments!.captures![0].amount.currency_code = "EUR";
    },
    (v: PayPalOrder) => {
      v.purchase_units![0].payments!.captures!.push(
        v.purchase_units![0].payments!.captures![0],
      );
    },
  ]) {
    const bad = structuredClone(paid);
    mutate(bad);
    assert.throws(
      () => confirmedCapture(bad, expected),
      /PAYPAL_PAYMENT_MISMATCH/,
    );
  }
});
test("PayPal REST creates server-priced digital checkout; webhook verifies full payload at PayPal", async (t) => {
  const originalFetch = global.fetch,
    previous = { ...process.env };
  Object.assign(process.env, {
    PAYPAL_MODE: "sandbox",
    PAYPAL_CLIENT_ID: "fixture-client",
    PAYPAL_CLIENT_SECRET: "fixture-secret",
    PAYPAL_WEBHOOK_ID: "fixture-webhook",
  });
  t.after(() => {
    global.fetch = originalFetch;
    for (const key of [
      "PAYPAL_MODE",
      "PAYPAL_CLIENT_ID",
      "PAYPAL_CLIENT_SECRET",
      "PAYPAL_WEBHOOK_ID",
    ]) {
      if (previous[key] === undefined) delete process.env[key];
      else process.env[key] = previous[key];
    }
  });
  const calls: { url: string; init?: RequestInit }[] = [];
  global.fetch = async (url, init) => {
    calls.push({ url: String(url), init });
    if (String(url).endsWith("oauth2/token"))
      return Response.json({ access_token: "fixture-token" });
    if (String(url).endsWith("verify-webhook-signature"))
      return Response.json({ verification_status: "SUCCESS" });
    return Response.json({
      id: expected.paypalOrderId,
      links: [
        {
          rel: "payer-action",
          href: "https://www.sandbox.paypal.com/checkoutnow?token=FIXTURE",
        },
      ],
    });
  };
  const input = {
    id: "561aa591-1ef0-4e44-9e6c-0af8e411d3df",
    title: "Fixture beat",
    amountMinor: 2000,
    currency: "USD",
    returnUrl: "https://hamloprod.org/paypal/return",
    cancelUrl: "https://hamloprod.org/paypal/return?cancelled=1",
  };
  await createPayPalOrder(input);
  await createPayPalOrder(input);
  const creates = calls.filter((c) => c.url.endsWith("/v2/checkout/orders"));
  const body = JSON.parse(creates[0].init!.body as string);
  assert.equal(body.purchase_units[0].amount.value, "20.00");
  assert.equal(body.purchase_units[0].custom_id, input.id);
  assert.equal(
    body.payment_source.paypal.experience_context.shipping_preference,
    "NO_SHIPPING",
  );
  assert.equal(
    new Headers(creates[0].init?.headers).get("PayPal-Request-Id"),
    new Headers(creates[1].init?.headers).get("PayPal-Request-Id"),
  );
  assert.equal(await verifyPayPalWebhook(new Headers(), {}), false);
  const event = {
    id: "EVENT",
    create_time: "2026-11-28T00:00:00Z",
    event_type: "CHECKOUT.ORDER.APPROVED",
    resource: {},
  };
  assert.ok(
    await verifyPayPalWebhook(
      new Headers({
        "paypal-transmission-sig": "signed",
        "paypal-transmission-id": "id",
        "paypal-transmission-time": event.create_time,
        "paypal-auth-algo": "SHA256withRSA",
        "paypal-cert-url": "https://api.sandbox.paypal.com/cert",
      }),
      event,
    ),
  );
  assert.deepEqual(
    JSON.parse(calls.at(-1)!.init!.body as string).webhook_event,
    event,
  );
  assert.ok(
    calls.every((c) => c.url.startsWith("https://api-m.sandbox.paypal.com/")),
    "no live requests",
  );
});
