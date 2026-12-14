import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { BookingReview } from "../features/BookingReview";
import { ridesApi } from "../api/rides";
import { places } from "../domain/passenger";
jest.mock("../state/AuthProvider", () => ({
  useAuth: () => ({ session: { accessToken: "test-passenger" } }),
}));
jest.mock("../api/rides", () => ({ ridesApi: { quote: jest.fn() } }));
jest.mock("@expo/vector-icons/Ionicons", () => "Icon");
jest.mock(
  "react-native-safe-area-context",
  () => require("react-native-safe-area-context/jest/mock").default,
);
const input = {
  pickup: places[0],
  destination: places[1],
  category: "go" as const,
};
beforeEach(() => {
  jest.useFakeTimers();
  jest.mocked(ridesApi.quote).mockReset();
});
afterEach(() => jest.useRealTimers());

test("quote expiry disables confirmation and refreshing requires the new fare to be confirmed", async () => {
  jest.mocked(ridesApi.quote).mockImplementation(async () => ({
    quoteToken: "quote",
    expiresAt: Date.now() + 5000,
    fare: {
      currency: "XAF",
      amount: 540,
      distanceMeters: 3000,
      durationSeconds: 480,
      ratePerKm: 180,
      discount: 0,
    },
    paymentMethods: ["cash"],
  }));
  const confirm = jest.fn();
  render(
    <BookingReview
      input={input}
      busy={false}
      error=""
      onClose={jest.fn()}
      onConfirm={confirm}
    />,
  );
  await act(async () => {});
  expect(
    screen.queryByRole("radio", { name: "Pay by card or mobile money" }),
  ).toBeNull();
  fireEvent.press(screen.getByRole("radio", { name: "Pay cash to driver" }));
  expect(
    screen.getByRole("button", { name: "Confirm and request driver" }),
  ).toBeEnabled();
  await act(async () => jest.advanceTimersByTime(5001));
  expect(
    screen.getByRole("button", { name: "Confirm and request driver" }),
  ).toBeDisabled();
  fireEvent.press(
    screen.getByRole("button", { name: "Confirm and request driver" }),
  );
  expect(confirm).not.toHaveBeenCalled();
  fireEvent.press(screen.getByRole("button", { name: "Refresh fare" }));
  await act(async () => {});
  expect(
    screen.getByRole("button", { name: "Confirm and request driver" }),
  ).toBeDisabled();
  fireEvent.press(screen.getByRole("radio", { name: "Pay cash to driver" }));
  fireEvent.press(
    screen.getByRole("button", { name: "Confirm and request driver" }),
  );
  expect(confirm).toHaveBeenCalledWith("quote", "cash");
});

test("a route-provider failure prevents booking without inventing a fare", async () => {
  jest
    .mocked(ridesApi.quote)
    .mockRejectedValue(new Error("Routing unavailable"));
  render(
    <BookingReview
      input={input}
      busy={false}
      error=""
      onClose={jest.fn()}
      onConfirm={jest.fn()}
    />,
  );
  await act(async () => {});
  expect(screen.getByText("Routing unavailable")).toBeTruthy();
  expect(
    screen.getByRole("button", { name: "Confirm and request driver" }),
  ).toBeDisabled();
  expect(screen.queryByText(/FCFA/)).toBeNull();
});

test("Flutterwave is offered only by a configured API and must be explicitly selected", async () => {
  jest.mocked(ridesApi.quote).mockResolvedValue({
    quoteToken: "quote",
    expiresAt: Date.now() + 300000,
    fare: {
      currency: "XAF",
      amount: 540,
      distanceMeters: 3000,
      durationSeconds: 480,
      ratePerKm: 180,
      discount: 0,
    },
    paymentMethods: ["cash", "flutterwave"],
  });
  const confirm = jest.fn();
  render(
    <BookingReview
      input={input}
      busy={false}
      error=""
      onClose={jest.fn()}
      onConfirm={confirm}
    />,
  );
  await act(async () => {});
  expect(
    screen.getByRole("button", { name: "Confirm and request driver" }),
  ).toBeDisabled();
  fireEvent.press(
    screen.getByRole("radio", { name: "Pay by card or mobile money" }),
  );
  fireEvent.press(
    screen.getByRole("button", { name: "Confirm and request driver" }),
  );
  expect(confirm).toHaveBeenCalledWith("quote", "flutterwave");
});
