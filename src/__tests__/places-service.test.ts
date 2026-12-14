import { Platform } from "react-native";
import { placeSearch } from "../places/service";
import {
  bookmarkPlace,
  initialState,
  parseState,
  type Place,
} from "../domain/passenger";
import { ApiError, createPassengerApi, passengerApi } from "../api/passenger";
import * as Location from "expo-location";

let mockModule: any;
jest.mock("../api/sessionStorage", () => ({
  sessionStorage: { read: jest.fn(async () => "passenger-token") },
}));
jest.mock("../api/passenger", () => ({
  ...jest.requireActual("../api/passenger"),
  passengerApi: { discovery: jest.fn(async () => []) },
}));
jest.mock("expo", () => ({ requireOptionalNativeModule: () => mockModule }));
jest.mock("expo-location", () => ({
  geocodeAsync: jest.fn(),
  reverseGeocodeAsync: jest.fn(),
  getForegroundPermissionsAsync: jest.fn(),
  requestForegroundPermissionsAsync: jest.fn(),
}));
const place: Place = {
  id: "google:one",
  name: "Provider place",
  address: "1 Example Street",
  latitude: -26.2,
  longitude: 28,
  provider: "google",
  providerId: "one",
};
beforeEach(() => {
  jest.replaceProperty(Platform, "OS", "android");
  jest.mocked(Location.geocodeAsync).mockReset().mockResolvedValue([]);
  jest.mocked(Location.reverseGeocodeAsync).mockReset().mockResolvedValue([]);
  jest
    .mocked(Location.getForegroundPermissionsAsync)
    .mockReset()
    .mockResolvedValue({ granted: true } as any);
  jest.mocked(Location.requestForegroundPermissionsAsync).mockReset();
  mockModule = {
    search: jest.fn().mockResolvedValue([]),
    resolve: jest.fn().mockResolvedValue(place),
    endSession: jest.fn().mockResolvedValue(undefined),
  };
});
afterEach(() => jest.restoreAllMocks());

test("native suggestions receive query and pickup bias, with no sample fallback", async () => {
  expect(
    await placeSearch.suggest(" Ex ", "session", {
      latitude: -26,
      longitude: 28,
    }),
  ).toEqual([]);
  expect(mockModule.search).toHaveBeenCalledWith("Ex", -26, 28, "session");
  mockModule = null;
  expect(await placeSearch.suggest("Ex", "session")).toEqual([]);
  expect(Location.geocodeAsync).toHaveBeenCalledWith("Ex");
  expect(passengerApi.discovery).not.toHaveBeenCalled();
});

test("Google favourites fetch fresh details; invalid coordinates are rejected", async () => {
  const bookmark = {
    id: "google:one",
    label: "Home",
    provider: "google" as const,
    providerId: "one",
  };
  expect(await placeSearch.saved(bookmark, "session")).toEqual(place);
  expect(mockModule.resolve).toHaveBeenCalledWith("one", "session");
  mockModule.resolve.mockResolvedValue({ ...place, latitude: 100 });
  await expect(placeSearch.resolve("one", "session")).rejects.toThrow(
    "valid location",
  );
  jest.replaceProperty(Platform, "OS", "ios");
  await expect(placeSearch.saved(bookmark, "session")).rejects.toThrow(
    "Apple Maps",
  );
});

test("existing Google favourites in Android Expo Go resolve through the API, not the device session", async () => {
  mockModule = null;
  jest.mocked(passengerApi.discovery).mockResolvedValueOnce(place);
  expect(
    await placeSearch.saved(
      {
        id: place.id,
        label: "Work",
        provider: "google",
        providerId: "one",
      },
      "bookmark",
    ),
  ).toEqual(place);
  expect(passengerApi.discovery).toHaveBeenLastCalledWith(
    "/v1/passenger/places/resolve",
    { id: "one", session: "bookmark" },
    "passenger-token",
  );
  expect(Location.geocodeAsync).not.toHaveBeenCalled();
});

test("Apple favourites remain usable on iOS and closing the picker ends its session", async () => {
  jest.replaceProperty(Platform, "OS", "ios");
  const apple = { ...place, id: "apple:one", provider: "apple" as const };
  expect(
    await placeSearch.saved(
      { id: apple.id, provider: "apple", label: "Work", place: apple },
      "session",
    ),
  ).toEqual(apple);
  expect(mockModule.resolve).not.toHaveBeenCalled();
  placeSearch.end("session");
  expect(mockModule.endSession).toHaveBeenCalledWith("session");
});

test("web search and selected details use the authenticated API; Google favourites re-resolve", async () => {
  jest.replaceProperty(Platform, "OS", "web");
  const discovery = jest.mocked(passengerApi.discovery);
  discovery
    .mockResolvedValueOnce([
      { id: "one", title: "Example", subtitle: "Sandton", provider: "google" },
    ])
    .mockResolvedValue(place);
  expect(await placeSearch.suggest("Example", "search-session")).toHaveLength(
    1,
  );
  expect(discovery).toHaveBeenCalledWith(
    "/v1/passenger/places/search",
    { query: "Example", session: "search-session" },
    "passenger-token",
  );
  expect(await placeSearch.resolve("one", "search-session")).toEqual(place);
  expect(
    await placeSearch.saved(
      {
        id: "google:one",
        provider: "google",
        providerId: "one",
        label: "Work",
      },
      "new-session",
    ),
  ).toEqual(place);
  expect(mockModule.search).not.toHaveBeenCalled();
});

test("a full pickup place sends only coordinates as the search bias", async () => {
  jest.replaceProperty(Platform, "OS", "web");
  const discovery = jest.mocked(passengerApi.discovery);
  discovery.mockResolvedValueOnce([]);
  const pickup: Place = {
    id: "current-location",
    name: "Current location",
    address: "Live GPS pickup",
    latitude: -26.1076,
    longitude: 28.0567,
  };
  await placeSearch.suggest("Sandton", "search-session", pickup);
  expect(discovery).toHaveBeenLastCalledWith(
    "/v1/passenger/places/search",
    {
      query: "Sandton",
      session: "search-session",
      bias: { latitude: pickup.latitude, longitude: pickup.longitude },
    },
    "passenger-token",
  );
});

test.each([
  [401, "Your session expired. Sign in again."],
  [429, "Please wait before refreshing again."],
  [503, "Address search is temporarily unavailable. Please try again later."],
])(
  "address search preserves the useful message for HTTP %s",
  async (status, message) => {
    jest.replaceProperty(Platform, "OS", "web");
    jest
      .mocked(passengerApi.discovery)
      .mockRejectedValueOnce(new ApiError(status, message));
    await expect(placeSearch.suggest("Sandton", "session")).rejects.toThrow(
      message,
    );
  },
);

test("a provider outage is not reported as a connection error", async () => {
  const originalFetch = global.fetch;
  global.fetch = jest.fn(async () => ({
    ok: false,
    status: 503,
  })) as unknown as typeof fetch;
  try {
    const api = createPassengerApi(() => "https://api.example.test");
    await expect(
      api.discovery(
        "/v1/passenger/places/search",
        { query: "Sandton", session: "session" },
        "token",
      ),
    ).rejects.toThrow(
      "Address search is temporarily unavailable. Please try again later.",
    );
  } finally {
    global.fetch = originalFetch;
  }
});

test("iOS without the custom module searches real Apple addresses and resolves the selected result", async () => {
  jest.replaceProperty(Platform, "OS", "ios");
  mockModule = null;
  jest
    .mocked(Location.geocodeAsync)
    .mockResolvedValue([{ latitude: -26.1076, longitude: 28.0567 }]);
  jest.mocked(Location.reverseGeocodeAsync).mockResolvedValue([
    {
      name: "Sandton City",
      streetNumber: "83",
      street: "Rivonia Road",
      district: "Sandton",
      city: "Johannesburg",
      region: "Gauteng",
      country: "South Africa",
      isoCountryCode: "ZA",
      postalCode: "2196",
      subregion: null,
      timezone: null,
      formattedAddress: null,
    },
  ]);
  expect(placeSearch.requiresSubmit()).toBe(true);
  const suggestions = await placeSearch.suggest(
    "Sandton City",
    "ios-go-session",
  );
  expect(Location.geocodeAsync).toHaveBeenCalledWith("Sandton City");
  expect(suggestions[0]).toMatchObject({
    title: "Sandton City",
    provider: "apple",
  });
  const selected = await placeSearch.resolve(
    suggestions[0].id,
    "ios-go-session",
  );
  expect(selected).toMatchObject({
    latitude: -26.1076,
    longitude: 28.0567,
    provider: "apple",
  });
  expect(selected.address).toContain("83 Rivonia Road");
  expect(passengerApi.discovery).not.toHaveBeenCalled();
  placeSearch.end("ios-go-session");
  await expect(
    placeSearch.resolve(suggestions[0].id, "ios-go-session"),
  ).rejects.toThrow("expired");
});

test("iOS address lookup returns no matches instead of inventing a place", async () => {
  jest.replaceProperty(Platform, "OS", "ios");
  mockModule = null;
  jest.mocked(Location.geocodeAsync).mockResolvedValue([]);
  expect(
    await placeSearch.suggest("Unknown address", "ios-empty-session"),
  ).toEqual([]);
  placeSearch.end("ios-empty-session");
});

test.each(["android", "ios"] as const)(
  "%s Expo Go searches the entered country and keeps valid coordinates when address enrichment fails",
  async (platform) => {
    jest.replaceProperty(Platform, "OS", platform);
    mockModule = null;
    jest.mocked(Location.geocodeAsync).mockResolvedValue([
      { latitude: 4.05, longitude: 9.7 },
      { latitude: NaN, longitude: 9.7 },
    ]);
    jest
      .mocked(Location.reverseGeocodeAsync)
      .mockRejectedValue(new Error("Geocoder busy"));
    expect(placeSearch.requiresSubmit()).toBe(true);
    const matches = await placeSearch.suggest(
      "Rue Joss, Douala, Cameroon",
      "cameroon",
    );
    expect(matches).toHaveLength(1);
    expect(Location.geocodeAsync).toHaveBeenCalledWith(
      "Rue Joss, Douala, Cameroon",
    );
    const selected = await placeSearch.resolve(matches[0].id, "cameroon");
    expect(selected).toMatchObject({
      latitude: 4.05,
      longitude: 9.7,
      address: "Rue Joss, Douala, Cameroon",
      provider: platform === "ios" ? "apple" : "device",
    });
    const bookmark = bookmarkPlace(selected, "Home");
    const restored = parseState(
      JSON.stringify({ ...initialState, saved: [bookmark] }),
    );
    expect(await placeSearch.saved(restored.saved[0], "reopened")).toEqual(
      selected,
    );
    expect(passengerApi.discovery).not.toHaveBeenCalled();
    placeSearch.end("cameroon");
  },
);

test("Android Expo Go asks for foreground permission before looking up an address", async () => {
  mockModule = null;
  jest
    .mocked(Location.getForegroundPermissionsAsync)
    .mockResolvedValue({ granted: false, canAskAgain: true } as any);
  jest
    .mocked(Location.requestForegroundPermissionsAsync)
    .mockResolvedValue({ granted: true } as any);
  expect(await placeSearch.suggest("Douala, Cameroon", "permission")).toEqual(
    [],
  );
  expect(Location.requestForegroundPermissionsAsync).toHaveBeenCalledTimes(1);
  expect(Location.geocodeAsync).toHaveBeenCalledWith("Douala, Cameroon");
  placeSearch.end("permission");
});

test("Android denied permission shows recovery instructions without calling search", async () => {
  mockModule = null;
  jest
    .mocked(Location.getForegroundPermissionsAsync)
    .mockResolvedValue({ granted: false, canAskAgain: false } as any);
  await expect(placeSearch.suggest("Douala", "denied")).rejects.toThrow(
    "Allow location access in settings",
  );
  expect(Location.requestForegroundPermissionsAsync).not.toHaveBeenCalled();
  expect(Location.geocodeAsync).not.toHaveBeenCalled();
  placeSearch.end("denied");
});

test("device geocoder failures are retryable and never produce fabricated coordinates", async () => {
  mockModule = null;
  jest
    .mocked(Location.geocodeAsync)
    .mockRejectedValueOnce(new Error("offline"));
  await expect(placeSearch.suggest("Douala", "retry")).rejects.toThrow(
    "Check your connection",
  );
  expect(await placeSearch.suggest("Douala", "retry")).toEqual([]);
  placeSearch.end("retry");
});

test("closing a device search while geocoding discards its results", async () => {
  mockModule = null;
  let complete!: (value: Location.LocationGeocodedLocation[]) => void;
  jest.mocked(Location.geocodeAsync).mockImplementationOnce(
    () =>
      new Promise((resolve) => {
        complete = resolve;
      }),
  );
  const pending = placeSearch.suggest("Douala", "closed");
  // Let the serialized lookup and permission check start.
  for (let i = 0; i < 10 && !complete; i++) await Promise.resolve();
  expect(complete).toBeDefined();
  placeSearch.end("closed");
  complete([{ latitude: 4.05, longitude: 9.7 }]);
  expect(await pending).toEqual([]);
  expect(Location.reverseGeocodeAsync).not.toHaveBeenCalled();
});
