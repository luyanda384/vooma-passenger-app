import { fireEvent, render, screen } from "@testing-library/react-native";
import { ProfileScreen } from "../features/ProfileScreen";
import { initialState, type PassengerState } from "../domain/passenger";

let mockState: PassengerState;
const mockSignOut = jest.fn(async () => {});

jest.mock("../state/PassengerProvider", () => ({
  usePassenger: () => ({
    state: mockState,
    update: (change: (state: PassengerState) => PassengerState) => {
      mockState = change(mockState);
    },
    reset: jest.fn(),
  }),
}));
jest.mock("../state/AuthProvider", () => ({
  useAuth: () => ({
    session: { passenger: { name: "Lebo Dube", email: "lebo@example.test", phone: "+27781234123" } },
    signOut: mockSignOut,
  }),
}));
jest.mock("@expo/vector-icons/Ionicons", () => "Icon");
jest.mock("react-native-safe-area-context", () =>
  require("react-native-safe-area-context/jest/mock").default,
);

beforeEach(() => {
  mockState = { ...initialState, name: "", rides: [], saved: [] };
});

test("personal details saves the passenger's display name", () => {
  render(<ProfileScreen onSaved={jest.fn()} />);
  expect(screen.getByText("Lebo Dube")).toBeTruthy();
  expect(screen.getByText("LD")).toBeTruthy();
  expect(screen.getByText("+27 78 *** 4123")).toBeTruthy();
  expect(screen.getByText("l***@example.test")).toBeTruthy();

  fireEvent.press(screen.getByRole("button", { name: "Personal details" }));
  fireEvent.changeText(screen.getByLabelText("Display name"), "Lebo Updated");
  fireEvent.press(screen.getByRole("button", { name: "Save details" }));
  expect(mockState.name).toBe("Lebo Updated");
  expect(screen.queryByRole("header", { name: "Personal details" })).toBeNull();
});

test("saved places still navigates and logout still requires confirmation", () => {
  const onSaved = jest.fn();
  render(<ProfileScreen onSaved={onSaved} />);
  fireEvent.press(screen.getByRole("button", { name: "Saved places" }));
  expect(onSaved).toHaveBeenCalledTimes(1);
  fireEvent.press(screen.getByRole("button", { name: "Log out" }));
  expect(mockSignOut).not.toHaveBeenCalled();
  fireEvent.press(screen.getByRole("button", { name: "Stay signed in" }));
  expect(screen.queryByRole("header", { name: "Log out?" })).toBeNull();
});
