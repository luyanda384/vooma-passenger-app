# Passenger maps

Home and active trip details use `react-native-maps`, the same native library as
the driver app. Markers show the selected pickup and destination. The camera
fits both endpoints and the recenter button restores that view.

Assigned rides show the driver's live car, road distance and traffic-aware ETA in the ride card. The map frames driver and pickup, then driver and destination after the trip starts. Positions interpolate briefly between received GPS fixes and rotate with movement; reduced-motion settings are respected. Google renderers draw the server route; MapKit shows the car and attributed estimates without Google geometry. GPS and ETA expire locally after 30 seconds so a network interruption cannot leave a stale live marker. Nearby-driver discovery pauses during an active request/trip.

The API needs `GOOGLE_ROUTES_API_KEY` with Routes API enabled. No key or a provider failure leaves live positioning available with an explicit unavailable ETA. These are traffic-aware estimates, not guaranteed arrival times. Driver GPS uploads are currently foreground-only; switching the driver app to external navigation pauses updates until Vooma returns to the foreground.

Home shows a rounded map sized to the available screen below its pickup header and greeting,
with destination search overlaid above the navbar. Demo request, fare and
scheduling controls have been removed from Home; selecting a destination only
updates the map and does not create a ride.
Home has no ride-options section, external maps button, Recent section or
place shortcut tiles; the external directions button
remains in active trip details. The map extends behind the floating navigation
bar, with search, recenter and provider attribution positioned above it. The
navbar's appearance is unchanged.

| Runtime                         | Embedded provider                                                  |
| ------------------------------- | ------------------------------------------------------------------ |
| Android Expo Go                 | Google Maps, using Expo Go's configuration                         |
| Android development/store build | Google Maps; requires the Android key                              |
| iOS Expo Go                     | Apple Maps (MapKit); Google native SDK is unavailable in this host |
| iOS development/store build     | Google Maps with `GOOGLE_MAPS_IOS_API_KEY`; otherwise Apple Maps   |
| Web                             | Google Maps with browser key; selected-place fallback without it   |

The map button opens Apple Maps on iOS and Google Maps on Android/web, showing
the selected pickup or driving directions between the selected endpoints using
HTTPS links. Apple MapKit is an iOS provider; it is not embedded on Android.
Opening external maps happens only after a tap. Link failures display a retryable
error. A native map loading timeout offers retry; missing Android configuration
leaves place selection and external Google Maps available.

## Native build configuration

Set this in the passenger project's local `.env` or build environment:

```dotenv
GOOGLE_MAPS_ANDROID_API_KEY=YOUR_RESTRICTED_ANDROID_KEY
GOOGLE_MAPS_IOS_API_KEY=YOUR_RESTRICTED_IOS_KEY
```

Enable Maps SDK for Android and Places API (New) in the same billing-enabled Google Cloud project.
Restrict the Android key to the passenger
package `com.vooma.passenger` and the correct signing certificate SHA-1 for each
build. Allow Maps SDK for Android and Places API (New) for this key. Driver-app
restrictions do not automatically authorize the passenger app. The native SDK
reads the existing Android manifest key; it is not exposed to JavaScript.
Do not put server routing credentials into this client.

`app.config.ts` supplies Android/iOS keys to the native config plugin and exposes
only configuration booleans through `extra`. iOS Expo Go always uses Apple Maps;
development/store builds use Google when the iOS key is configured.
Rebuild the native app after adding or
changing a key; restarting Metro cannot update the installed binary. Expo Go
uses its own native configuration. No keys are committed in this repository.

## Live address suggestions

`modules/vooma-places` provides the native search APIs. All three pickers (pickup,
destination, Add new place) use it through `src/places/service.ts`:

- iOS: `MKLocalSearchCompleter` returns matching addresses and points of interest;
  `MKLocalSearch.Request(completion:)` resolves a selected result. No API key is needed.
- Android: Places SDK for Android (New) returns autocomplete predictions, then
  fetches ID, display name, formatted address and location for the selected place.
  Autocomplete and selection share a session token; closing the picker ends it.
- Requests start after two characters and a 300 ms typing pause. The current
  pickup biases nearby results without restricting searches to that location.
  Outdated responses and selections after dismissal are ignored. Errors, no
  matches and retry are explicit; no sample catalogue is used.

**Full native autocomplete requires a development or store build. Expo Go cannot
load the local native module.** In Android and iOS Expo Go, the picker instead uses
the device address geocoder included in Expo Location: enter a place or complete
street address with its suburb/city and tap **Search addresses** (or the keyboard
Search key). Review the returned address and select it. This is address lookup,
not autocomplete, so short partial business names may need a more precise query.
Lookups are serialized and run only after Search to respect geocoder limits.
Results and pending selections are discarded when the picker closes. Queries are
sent as entered, without appending South Africa or dropping other countries.
If reverse geocoding fails, the real forward-geocoded coordinates remain selectable
with the entered address as their label. Review the map pin before requesting a ride.
Android requires foreground location permission for this lookup; iOS does not.
Neither Expo Go search path needs the server Google Places key. Availability still
depends on the device's geocoding service and network. Android device results are
identified separately from Google Places IDs and saved locally with their coordinates.

`expo-dev-client` is installed. Build Android with `npm run build:android`
on a machine with Android Studio/SDK, or iOS with `npm run build:ios` on a Mac with
Xcode. Then use `npm run start:dev` and open the installed Vooma app.
Rebuild after native module or key changes. Web uses the authenticated passenger
Google Places API and requires `GOOGLE_PLACES_API_KEY` in the API environment,
with Places API (New) enabled. A Routes-only key cannot authorize Places requests.
Existing Google Place ID favourites also require Places access to load fresh details.

Saved starts empty. Passengers choose a real search result and enter a label such
as Home or Work. Google favourites persist only the place ID and passenger's label;
fresh details are fetched when used. Apple and Android device favourites store the selected address
and coordinates locally. Favourites are offered when pickup/destination search is
empty. Schema v1 sample IDs migrate to an empty Saved list; other local data is
preserved. Legacy simulated rides remain in storage but are excluded from ride
lists. Saved no longer derives fake Recent places from sample data or trip previews.

## Location and ride limits

Home requests foreground location permission on entry and subscribes to device
updates, using the same location lifecycle as the driver app. Pickup defaults
to a fresh GPS fix and moves with the passenger. The pickup-header dropdown
opens the live address picker. Passengers can type a partial place/address or
choose a saved favourite. Autocomplete itself does not require GPS permission.
A manually chosen pickup stays fixed and stops the GPS watcher;
**Use my current location** switches back to live tracking.

In live mode, a fix must be at most 30 seconds old, within 100 metres of
reported accuracy, and contain valid coordinates.

Denied permission, disabled location services, timeout and inaccurate/stale
fixes show recovery controls instead of a fabricated live pickup.
Manual pickup and destination selection remain available. A selected manual
pickup can be displayed without a live fix. The initial map region is only a map
viewport; it never creates a sample pickup pin. Tracking stops on backgrounding
or leaving Home and resumes with a new permission check on returning to the
foreground. iOS temporary inactive states, including permission dialogs, do
not interrupt a pending location request. No background tracking is enabled.

Live requests, assignment and tracking use passenger-authorized ride endpoints.
Google maps draw actual provider route geometry. MapKit keeps live car markers
and distance/ETA without drawing Google geometry. Fare calculation remains separate.

## Verify on devices

- Android Expo Go and a signed Android build: tiles, markers, endpoint framing,
  recenter, directions, and missing/invalid key behavior.
- Android and iPhone Expo Go: enter a complete address and city, tap Search addresses,
  select the result, and check its map pin. Test permission denial on Android,
  an address outside South Africa, saving/reopening, and offline retry.
- iOS development/store builds: Google map/route with the configured iOS key, Apple fallback without it.
- In native builds: search partial street names, businesses and suburbs in all
  three pickers; select results and verify coordinates. Save, restart and select a
  favourite. Test rapid typing, empty results, offline recovery and dismissal.
- Android: confirm Places API (New) activation and package/SHA-1 restrictions.
- Allow/deny foreground location; verify destination selection still works and
  live pickup requires a fresh fix. Test manual address selection and
  switching back to live pickup. Move the device and confirm the pickup pin
  updates; test leaving Home and background/foreground recovery.
- Pan/zoom, change pickup/destination, reopen an active trip, and test offline
  loading/retry and external map opening with/without Google Maps installed.

Unit tests and bundle export do not verify native SDK keys or on-device tiles.
Native Swift/Kotlin compilation and provider-backed device searches must also be
verified on machines with the appropriate native toolchains.

Search references: [Apple autocomplete](https://developer.apple.com/documentation/mapkit/mklocalsearchcompleter),
[Google autocomplete](https://developers.google.com/maps/documentation/places/android-sdk/place-autocomplete),
[Google Places setup](https://developers.google.com/maps/documentation/places/android-sdk/config),
[Expo local modules](https://docs.expo.dev/modules/get-started/).

References: [Expo maps setup](https://docs.expo.dev/versions/latest/sdk/map-view/),
[Google Maps URLs](https://developers.google.com/maps/documentation/urls/get-started),
[Apple Map Links](https://developer.apple.com/library/archive/featuredarticles/iPhoneURLScheme_Reference/MapLinks/MapLinks.html).

Location subscription reference: [Expo Location](https://docs.expo.dev/versions/latest/sdk/location/).
