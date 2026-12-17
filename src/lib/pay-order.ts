import { accountApi } from "@/lib/account-api";
import { handleGetpayInitiate, type GetpaySdkPayload } from "@/lib/getpay-client";

export async function startOrderPayment(orderId: number) {
  const body = await accountApi<{
    payment_url?: string;
    kind?: string;
    sdk?: GetpaySdkPayload;
    payment_id?: number;
  }>("/api/v1/payments/initiate", {
    method: "POST",
    body: JSON.stringify({ order_id: orderId, gateway: "getpay" }),
  });
  await handleGetpayInitiate(body);
}
