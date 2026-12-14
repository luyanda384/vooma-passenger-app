import * as Location from "expo-location";
import { Platform } from "react-native";
import type { Place } from "../domain/passenger";
import type { Suggestion } from "./service";

type Search = { places: Map<string, Place> };
const sessions = new Map<string, Search>();
let queue: Promise<void> = Promise.resolve();

// Expo Go includes device geocoding, but cannot load our custom Places module.
// Run only on explicit submit and serialize lookups to respect geocoder limits.
export const deviceAddressSearch = {
  suggest(query: string, session: string): Promise<Suggestion[]> {
    const search: Search = { places: new Map() };
    sessions.set(session, search);
    const task = queue.then(async () => {
      if (sessions.get(session) !== search) return [];
      if (Platform.OS === "android") {
        let permission = await Location.getForegroundPermissionsAsync();
        if (!permission.granted && permission.canAskAgain)
          permission = await Location.requestForegroundPermissionsAsync();
        if (!permission.granted)
          throw new Error(
            "Allow location access in settings to search for addresses on this device.",
          );
      }
      if (sessions.get(session) !== search) return [];
      try {
        const text = query.trim();
        const provider = Platform.OS === "ios" ? "apple" : "device";
        const fixes = await Location.geocodeAsync(text);
        const matches: Suggestion[] = [];
        for (const fix of fixes.slice(0, 3)) {
          if (sessions.get(session) !== search) return [];
          if (
            !Number.isFinite(fix.latitude) ||
            Math.abs(fix.latitude) > 90 ||
            !Number.isFinite(fix.longitude) ||
            Math.abs(fix.longitude) > 180
          )
            continue;
          // A failed label lookup must not discard a successful coordinate lookup.
          const [address] = await Location.reverseGeocodeAsync({
            latitude: fix.latitude,
            longitude: fix.longitude,
          }).catch(() => []);
          if (sessions.get(session) !== search) return [];
          const street = [address?.streetNumber, address?.street]
            .filter(Boolean)
            .join(" ");
          const fullAddress =
            address?.formattedAddress?.trim() ||
            [
              ...new Set(
                [
                  street,
                  address?.district,
                  address?.city,
                  address?.region,
                  address?.postalCode,
                  address?.country,
                ].filter(Boolean),
              ),
            ].join(", ") ||
            text;
          const id = `${provider}:geocode:${fix.latitude}:${fix.longitude}`;
          if (search.places.has(id)) continue;
          const title =
            address?.name && address.name !== address.streetNumber
              ? address.name
              : street || text;
          const place: Place = {
            id,
            name: title,
            address: fullAddress,
            latitude: fix.latitude,
            longitude: fix.longitude,
            provider,
          };
          search.places.set(id, place);
          matches.push({ id, title, subtitle: fullAddress, provider });
        }
        return sessions.get(session) === search ? matches : [];
      } catch {
        throw new Error(
          "Address lookup could not finish. Check your connection and search with a full street address and city.",
        );
      }
    });
    queue = task.then(
      () => {},
      () => {},
    );
    return task;
  },
  async resolve(id: string, session: string): Promise<Place> {
    const place = sessions.get(session)?.places.get(id);
    if (!place)
      throw new Error("This result has expired. Search for the address again.");
    return place;
  },
  end(session: string) {
    sessions.delete(session);
  },
};
