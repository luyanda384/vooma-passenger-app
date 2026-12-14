import {
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react-native";
import * as WebBrowser from "expo-web-browser";
import { RidePayment } from "../features/RidePayment";
import { paymentsApi } from "../api/payments";
import type { LiveRide } from "../api/rides";

jest.mock("../state/AuthProvider", () => ({
  useAuth: () => ({ session: { accessToken: "passenger" } }),
}));
jest.mock("../api/payments", () => ({ paymentsApi: { request: jest.fn() } }));
jest.mock("expo-web-browser", () => ({ openBrowserAsync: jest.fn() }));
jest.mock("@expo/vector-icons/Ionicons", () => "Icon");
const ride = {
  id: "ride",
  status: "completed",
  payment: { method: "flutterwave", status: "due" },
} as LiveRide;
beforeEach(() => {
  jest.mocked(paymentsApi.request).mockReset();
  jest
    .mocked(WebBrowser.openBrowserAsync)
    .mockReset()
    .mockResolvedValue({ type: "cancel" } as any);
});

test("closing checkout never marks paid unless the API verifies receipt", async () => {
  jest
    .mocked(paymentsApi.request)
    .mockResolvedValueOnce({
      status: "due",
      url: "https://checkout.flutterwave.com/pay/id",
    })
    .mockResolvedValueOnce({ status: "due" })
    .mockResolvedValueOnce({ status: "received" });
  render(<RidePayment ride={ride} />);
  fireEvent.press(screen.getByRole("button", { name: "Pay with Flutterwave" }));
  await waitFor(() =>
    expect(paymentsApi.request).toHaveBeenCalledWith(
      "passenger",
      "ride",
      "verify",
    ),
  );
  expect(screen.queryByText("Flutterwave payment confirmed")).toBeNull();
  fireEvent.press(screen.getByRole("button", { name: "Check payment status" }));
  await screen.findByText("Flutterwave payment confirmed");
  expect(WebBrowser.openBrowserAsync).toHaveBeenCalledTimes(1);
  expect(
    screen.queryByRole("button", { name: "Pay with Flutterwave" }),
  ).toBeNull();
});

test("already-paid responses skip checkout and gateway outages leave payment retryable", async () => {
  jest
    .mocked(paymentsApi.request)
    .mockRejectedValueOnce(new Error("Provider unavailable"))
    .mockResolvedValueOnce({ status: "received" });
  render(<RidePayment ride={ride} />);
  fireEvent.press(screen.getByRole("button", { name: "Pay with Flutterwave" }));
  await screen.findByText("Provider unavailable");
  expect(WebBrowser.openBrowserAsync).not.toHaveBeenCalled();
  fireEvent.press(screen.getByRole("button", { name: "Pay with Flutterwave" }));
  await screen.findByText("Flutterwave payment confirmed");
  expect(WebBrowser.openBrowserAsync).not.toHaveBeenCalled();
});
