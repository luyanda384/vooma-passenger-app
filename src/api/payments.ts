import { ApiError, passengerApi } from "./passenger";

type PaymentResult = { status: "due" | "received"; url?: string };
export const paymentsApi = {
  async request(
    token: string,
    rideId: string,
    action: "checkout" | "verify",
  ): Promise<PaymentResult> {
    const data = (await passengerApi.ride(
      `/v1/passenger/rides/${encodeURIComponent(rideId)}/payment/${action}`,
      token,
      {},
    )) as PaymentResult;
    if (!data || !["due", "received"].includes(data.status))
      throw new ApiError(0, "Could not verify your payment. Please try again.");
    if (action === "checkout" && data.status === "due") {
      let valid = false;
      try {
        const url = new URL(data.url!);
        valid =
          url.protocol === "https:" &&
          url.hostname === "checkout.flutterwave.com" &&
          !url.port &&
          !url.username &&
          !url.password;
      } catch {}
      if (!valid)
        throw new ApiError(
          0,
          "Could not open secure checkout. Please try again.",
        );
    }
    return data;
  },
};
