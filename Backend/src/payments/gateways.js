import { HttpError } from "../lib/http-error.js";

function getPublicApiBaseUrl() {
  let url;
  try {
    url = new URL(process.env.PUBLIC_API_URL || "");
  } catch {
    throw new HttpError(503, "Set PUBLIC_API_URL to the public HTTPS address of the API");
  }
  if (url.protocol !== "https:") {
    throw new HttpError(503, "Payment provider callbacks require PUBLIC_API_URL to use HTTPS");
  }
  return url.toString().replace(/\/+$/, "");
}

async function postForm(url, fields, headers = {}) {
  let response;
  try {
    response = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded", ...headers },
      body: new URLSearchParams(fields),
      signal: AbortSignal.timeout(12000),
    });
  } catch {
    throw new HttpError(502, "Could not reach the payment provider");
  }
  const responseText = await response.text();
  let data;
  try {
    data = JSON.parse(responseText);
  } catch {
    throw new HttpError(502, "Payment provider returned an invalid response");
  }
  if (!response.ok) {
    throw new HttpError(422, data.message || data.error || "Payment provider rejected this checkout request");
  }
  return data;
}

export async function startSslCommerzCheckout({ payment, customer, eventTitle }) {
  const storeId = process.env.SSLCOMMERZ_STORE_ID;
  const storePassword = process.env.SSLCOMMERZ_STORE_PASSWORD;
  const publicApiUrl = getPublicApiBaseUrl();
  const frontendUrl = process.env.FRONTEND_URL || "http://localhost:5173";
  if (!storeId || !storePassword) {
    throw new HttpError(503, "Configure SSLCOMMERZ sandbox credentials in Backend/.env");
  }

  const transactionId = `GTH${payment.id.replaceAll("-", "").slice(0, 24)}`;
  const callbackUrl = new URL("/api/webhooks/sslcommerz/return", publicApiUrl);
  callbackUrl.searchParams.set("paymentId", payment.id);
  const data = await postForm("https://sandbox.sslcommerz.com/gwprocess/v4/api.php", {
    store_id: storeId,
    store_passwd: storePassword,
    total_amount: Number(payment.amount).toFixed(2),
    currency: payment.currency,
    tran_id: transactionId,
    success_url: callbackUrl.toString(),
    fail_url: callbackUrl.toString(),
    cancel_url: callbackUrl.toString(),
    ipn_url: `${publicApiUrl}/api/webhooks/sslcommerz`,
    product_name: eventTitle.slice(0, 255),
    product_category: "Event ticket",
    product_profile: "non-physical-goods",
    shipping_method: "NO",
    cus_name: customer.name.slice(0, 50),
    cus_email: customer.email.slice(0, 50),
    cus_phone: customer.phone,
    cus_add1: customer.address,
    cus_city: customer.city,
    cus_country: customer.country,
    num_of_item: String(payment.quantity),
  });

  if (data.status !== "SUCCESS" || !data.GatewayPageURL) {
    throw new HttpError(502, data.failedreason || "SSLCOMMERZ could not start checkout");
  }
  return { provider: "sslcommerz", providerRequestId: transactionId, checkoutUrl: data.GatewayPageURL };
}

export async function startHitPayCheckout({ payment, customer, eventTitle }) {
  const apiKey = process.env.HITPAY_API_KEY;
  if (!apiKey) {
    throw new HttpError(503, "Configure the HitPay sandbox API key in Backend/.env");
  }
  getPublicApiBaseUrl();
  const frontendUrl = process.env.FRONTEND_URL || "http://localhost:5173";
  const callbackUrl = new URL("/payment/result", frontendUrl);
  callbackUrl.searchParams.set("paymentId", payment.id);
  const data = await postForm("https://api.sandbox.hit-pay.com/v1/payment-requests", {
    amount: Number(payment.amount).toFixed(2),
    currency: payment.currency,
    name: customer.name,
    email: customer.email,
    purpose: `Gatherly: ${eventTitle}`.slice(0, 255),
    reference_number: payment.id,
    redirect_url: callbackUrl.toString(),
    allow_repeated_payments: "false",
  }, {
    "X-BUSINESS-API-KEY": apiKey,
    "X-Requested-With": "XMLHttpRequest",
  });

  if (!data.id || !data.url) {
    throw new HttpError(502, "HitPay did not return a checkout URL");
  }
  return { provider: "hitpay", providerRequestId: data.id, checkoutUrl: data.url };
}

export async function validateSslCommerzTransaction(validationId) {
  const storeId = process.env.SSLCOMMERZ_STORE_ID;
  const storePassword = process.env.SSLCOMMERZ_STORE_PASSWORD;
  if (!storeId || !storePassword) {
    throw new HttpError(503, "SSLCOMMERZ credentials are not configured");
  }

  const url = new URL("https://sandbox.sslcommerz.com/validator/api/validationserverAPI.php");
  url.searchParams.set("val_id", validationId);
  url.searchParams.set("store_id", storeId);
  url.searchParams.set("store_passwd", storePassword);
  url.searchParams.set("format", "json");
  let response;
  try {
    response = await fetch(url, { signal: AbortSignal.timeout(12000) });
  } catch {
    throw new HttpError(502, "Could not reach SSLCOMMERZ transaction verification");
  }
  if (!response.ok) throw new HttpError(502, "SSLCOMMERZ transaction verification failed");
  try {
    return await response.json();
  } catch {
    throw new HttpError(502, "SSLCOMMERZ returned an invalid validation response");
  }
}
