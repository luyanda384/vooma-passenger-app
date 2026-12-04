import { classifyFix, type LocationFix } from "../location/controller";
import { pickupFromLocation } from "../location/useLivePickup";
import { useLivePickup } from "../location/useLivePickup";
import { useLocation } from "../location/useLocation";
import { act, renderHook } from "@testing-library/react-native";
import { reverseGeocodeAsync } from "expo-location";

jest.mock("../location/useLocation", () => ({ useLocation: jest.fn() }));
jest.mock("expo-location", () => ({ reverseGeocodeAsync: jest.fn() }));
const fix = (): LocationFix => ({
  timestamp: Date.now(),
  accuracy: 10,
  latitude: -26.1,
  longitude: 28.05,
});

test("only a recent, accurate coordinate becomes a live pickup", () => {
  expect(pickupFromLocation({ status: "ready", fix: fix() })).toMatchObject({
    id: "current-location",
    latitude: -26.1,
    longitude: 28.05,
    address: "",
  });
  expect(
    pickupFromLocation({
      status: "ready",
      fix: { ...fix(), timestamp: Date.now() - 31000 },
    }),
  ).toBeNull();
  expect(
    pickupFromLocation({ status: "ready", fix: { ...fix(), accuracy: 500 } }),
  ).toBeNull();
  expect(pickupFromLocation({ status: "paused", fix: fix() })).toBeNull();
});

test.each([NaN, Infinity, 91, -91])(
  "invalid latitude %s cannot be used for pickup",
  (latitude) => {
    expect(classifyFix({ ...fix(), latitude }, Date.now())).toBe("error");
    expect(
      pickupFromLocation({ status: "ready", fix: { ...fix(), latitude } }),
    ).toBeNull();
  },
);

test("live pickup submits the resolved address and rejects an address from an older GPS area", async () => {
  const state = { status: "ready" as const, fix: fix() };
  let snapshot = state;
  jest.mocked(useLocation).mockReturnValue({
    ...state,
    start: jest.fn(),
    stop: jest.fn(),
    getSnapshot: () => snapshot,
  });
  jest
    .mocked(reverseGeocodeAsync)
    .mockResolvedValue([
      { formattedAddress: "12 Main Road, Sandton" } as Awaited<
        ReturnType<typeof reverseGeocodeAsync>
      >[number],
    ]);
  const { result } = renderHook(() => useLivePickup());
  expect(result.current.pickup?.address).toBe("");
  await act(async () => {});
  expect(result.current.getPickup()).toMatchObject({
    address: "12 Main Road, Sandton",
    latitude: -26.1,
    longitude: 28.05,
  });
  snapshot = { ...state, fix: { ...fix(), longitude: 28.07 } };
  expect(result.current.getPickup()?.address).toBe("");
});

test("failed address lookup offers manual pickup selection without using coordinates as an address", async () => {
  const state = { status: "ready" as const, fix: fix() };
  jest.mocked(useLocation).mockReturnValue({
    ...state,
    start: jest.fn(),
    stop: jest.fn(),
    getSnapshot: () => state,
  });
  jest.mocked(reverseGeocodeAsync).mockRejectedValue(new Error("offline"));
  const { result } = renderHook(() => useLivePickup());
  await act(async () => {});
  expect(result.current.getPickup()?.address).toBe("");
  expect(result.current.message).toContain("Change pickup");
});
