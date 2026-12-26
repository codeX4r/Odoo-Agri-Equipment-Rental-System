import { createHmac, randomUUID, timingSafeEqual } from "node:crypto";
import { env } from "../env.js";
import { ApiError } from "./errors.js";

/** Online payments in test mode, so no real money moves. With Razorpay test keys its page opens, without them our own test page. */
export async function createOrder(amount: string, receipt: string) {
  if (!env.RAZORPAY) return `test_${randomUUID()}`;
  const { keyId, keySecret } = env.RAZORPAY;
  const response = await fetch("https://api.razorpay.com/v1/orders", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Basic ${Buffer.from(`${keyId}:${keySecret}`).toString("base64")}` },
    body: JSON.stringify({ amount: Math.round(Number(amount) * 100), currency: "INR", receipt }), // in paise
    signal: AbortSignal.timeout(10_000),
  }).catch(() => null);
  const order = (await response?.json().catch(() => null)) as { id?: string } | null;
  if (!response?.ok || !order?.id) {
    console.error(`Razorpay order failed: ${response?.status ?? "no answer"}`);
    throw new ApiError(502, "GATEWAY_FAILED", "The payment page did not open. Nothing was paid. Try again.");
  }
  return order.id;
}

export type Proof = { payment_id?: string | undefined; signature?: string | undefined };
/** The number of the payment. Razorpay signs our order with the secret, so a browser cannot claim a payment that was not made. */
export function paymentNumber(orderId: string, { payment_id, signature }: Proof) {
  if (!env.RAZORPAY) return `TEST-${orderId.slice(-12).toUpperCase()}`;
  const mine = createHmac("sha256", env.RAZORPAY.keySecret).update(`${orderId}|${payment_id}`).digest();
  const theirs = Buffer.from(signature ?? "", "hex");
  if (!payment_id || mine.length !== theirs.length || !timingSafeEqual(mine, theirs)) {
    throw new ApiError(422, "NOT_PAID", "This payment could not be confirmed. Call the office if money was taken.");
  }
  return payment_id;
}
