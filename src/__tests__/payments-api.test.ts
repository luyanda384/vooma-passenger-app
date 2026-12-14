import { paymentsApi } from "../api/payments";
import { passengerApi } from "../api/passenger";
jest.mock("../api/passenger", () => ({
  ...jest.requireActual("../api/passenger"),
  passengerApi: { ride: jest.fn() },
}));
test.each([
  "javascript:alert(1)",
  "https://checkout.flutterwave.com.evil.test/pay",
  "http://checkout.flutterwave.com/pay",
])("rejects an unsafe checkout URL %s", async (url) => {
  jest.mocked(passengerApi.ride).mockResolvedValue({ status: "due", url });
  await expect(
    paymentsApi.request("token", "ride", "checkout"),
  ).rejects.toThrow("secure checkout");
});
test("checkout authenticates and sends no client-supplied fare", async () => {
  jest
    .mocked(passengerApi.ride)
    .mockResolvedValue({
      status: "due",
      url: "https://checkout.flutterwave.com/pay/id",
    });
  await paymentsApi.request("token", "ride", "checkout");
  expect(passengerApi.ride).toHaveBeenCalledWith(
    "/v1/passenger/rides/ride/payment/checkout",
    "token",
    {},
  );
});
