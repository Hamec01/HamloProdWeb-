import { paypalConfig } from "./config";

export type PayPalOrder = {
  id: string;
  status: string;
  intent?: string;
  purchase_units?: {
    custom_id?: string;
    reference_id?: string;
    amount?: { currency_code: string; value: string };
    payments?: { captures?: PayPalCapture[] };
  }[];
  links?: { rel: string; href: string }[];
};
export type PayPalCapture = {
  id: string;
  status: string;
  final_capture?: boolean;
  amount: { currency_code: string; value: string };
};

export function amountMinor(value: unknown): number | null {
  if (typeof value !== "string" || !/^\d{1,8}\.\d{2}$/.test(value)) return null;
  const [whole, decimal] = value.split(".");
  const minor = Number(whole) * 100 + Number(decimal);
  return Number.isSafeInteger(minor) ? minor : null;
}
export function validApprovalUrl(value: string, mode: string) {
  try {
    const url = new URL(value);
    return (
      url.protocol === "https:" &&
      url.hostname ===
        (mode === "live" ? "www.paypal.com" : "www.sandbox.paypal.com") &&
      !url.username &&
      !url.password &&
      ["/checkoutnow", "/checkoutweb/signup"].includes(url.pathname)
    );
  } catch {
    return false;
  }
}

// Tokens remain server-only. A fresh token per operation avoids stale credentials
// across secret rotations; all external calls have finite deadlines.
async function accessToken() {
  const config = paypalConfig();
  const response = await fetch(`${config.baseUrl}/v1/oauth2/token`, {
    method: "POST",
    headers: {
      Authorization: `Basic ${Buffer.from(`${config.clientId}:${config.clientSecret}`).toString("base64")}`,
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: "grant_type=client_credentials",
    cache: "no-store",
    signal: AbortSignal.timeout(12000),
  });
  const data = await response.json().catch(() => null);
  if (!response.ok || typeof data?.access_token !== "string")
    throw Error("PAYPAL_AUTH_FAILED");
  return { ...config, token: data.access_token as string };
}
async function call(
  path: string,
  method = "GET",
  body?: unknown,
  requestId?: string,
) {
  const config = await accessToken();
  const response = await fetch(`${config.baseUrl}${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${config.token}`,
      "Content-Type": "application/json",
      Prefer: "return=representation",
      ...(requestId ? { "PayPal-Request-Id": requestId } : {}),
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    cache: "no-store",
    signal: AbortSignal.timeout(15000),
  });
  const data = await response.json().catch(() => null);
  if (!response.ok)
    throw Error(
      response.status === 404
        ? "PAYPAL_ORDER_NOT_FOUND"
        : "PAYPAL_REQUEST_FAILED",
    );
  return data;
}
function orderId(id: string) {
  if (!/^[A-Z0-9]{10,32}$/.test(id)) throw Error("PAYPAL_INVALID_ORDER");
  return encodeURIComponent(id);
}
export async function createPayPalOrder(input: {
  id: string;
  title: string;
  amountMinor: number;
  currency: string;
  returnUrl: string;
  cancelUrl: string;
}) {
  if (
    !Number.isSafeInteger(input.amountMinor) ||
    input.amountMinor < 1 ||
    !["EUR", "USD"].includes(input.currency)
  )
    throw Error("PAYPAL_INVALID_AMOUNT");
  const order = (await call(
    "/v2/checkout/orders",
    "POST",
    {
      intent: "CAPTURE",
      purchase_units: [
        {
          reference_id: input.id,
          custom_id: input.id,
          description: input.title.slice(0, 127),
          amount: {
            currency_code: input.currency,
            value: (input.amountMinor / 100).toFixed(2),
          },
        },
      ],
      payment_source: {
        paypal: {
          experience_context: {
            brand_name: "HamloProd",
            shipping_preference: "NO_SHIPPING",
            user_action: "PAY_NOW",
            payment_method_preference: "IMMEDIATE_PAYMENT_REQUIRED",
            return_url: input.returnUrl,
            cancel_url: input.cancelUrl,
          },
        },
      },
    },
    input.id,
  )) as PayPalOrder;
  const approvalUrl =
    order.links?.find((link) => ["approve", "payer-action"].includes(link.rel))
      ?.href ?? "";
  if (
    !order.id ||
    !/^[A-Z0-9]{10,32}$/.test(order.id) ||
    !validApprovalUrl(approvalUrl, paypalConfig().mode)
  )
    throw Error("PAYPAL_RESPONSE_INVALID");
  return { id: order.id, approvalUrl };
}
export async function retrievePayPalOrder(id: string): Promise<PayPalOrder> {
  return call(`/v2/checkout/orders/${orderId(id)}`);
}
export async function capturePayPalOrder(
  id: string,
  paymentId: string,
): Promise<PayPalOrder> {
  return call(
    `/v2/checkout/orders/${orderId(id)}/capture`,
    "POST",
    {},
    `cap-${paymentId.replaceAll("-", "")}`,
  );
}
export async function retrievePayPalCapture(
  id: string,
): Promise<PayPalCapture> {
  return call(`/v2/payments/captures/${orderId(id)}`);
}
export async function verifyPayPalWebhook(headers: Headers, event: unknown) {
  const id = paypalConfig().webhookId;
  if (!id) throw Error("PAYPAL_NOT_CONFIGURED");
  const signature = headers.get("paypal-transmission-sig"),
    transmissionId = headers.get("paypal-transmission-id"),
    time = headers.get("paypal-transmission-time"),
    algorithm = headers.get("paypal-auth-algo"),
    cert = headers.get("paypal-cert-url");
  if (!signature || !transmissionId || !time || !algorithm || !cert)
    return false;
  // Verification is performed by PayPal; no request-supplied certificate is fetched locally.
  const result = await call(
    "/v1/notifications/verify-webhook-signature",
    "POST",
    {
      auth_algo: algorithm,
      cert_url: cert,
      transmission_id: transmissionId,
      transmission_sig: signature,
      transmission_time: time,
      webhook_id: id,
      webhook_event: event,
    },
  );
  return result?.verification_status === "SUCCESS";
}

export function confirmedCapture(
  order: PayPalOrder,
  expected: {
    id: string;
    paypalOrderId: string | null;
    amountMinor: number;
    currency: string;
  },
) {
  if (
    order.id !== expected.paypalOrderId ||
    order.intent !== "CAPTURE" ||
    order.purchase_units?.length !== 1
  )
    throw Error("PAYPAL_PAYMENT_MISMATCH");
  const unit = order.purchase_units[0];
  if (
    unit.custom_id !== expected.id ||
    unit.reference_id !== expected.id ||
    unit.amount?.currency_code !== expected.currency ||
    amountMinor(unit.amount?.value) !== expected.amountMinor
  )
    throw Error("PAYPAL_PAYMENT_MISMATCH");
  if (order.status !== "COMPLETED") return null;
  const captures = unit.payments?.captures ?? [];
  if (captures.length > 1) throw Error("PAYPAL_PAYMENT_MISMATCH");
  if (captures.length === 0 || captures[0].status !== "COMPLETED") return null;
  const capture = captures[0];
  if (
    !/^[A-Z0-9]{10,32}$/.test(capture.id) ||
    capture.final_capture !== true ||
    capture.amount.currency_code !== expected.currency ||
    amountMinor(capture.amount.value) !== expected.amountMinor
  )
    throw Error("PAYPAL_PAYMENT_MISMATCH");
  return capture;
}
