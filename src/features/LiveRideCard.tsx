import { useState } from "react";
import { Text, TextInput, View } from "react-native";
import { Button, Notice, ui } from "../ui/components";
import { services } from "../domain/passenger";
import type { LiveRide } from "../api/rides";
import { RidePayment } from "./RidePayment";
import { freshTracking, formatDistance, formatEta } from "../api/ride-tracking";
export function LiveRideCard({
  ride,
  busy,
  onCancel,
  onRate,
}: {
  ride: LiveRide;
  busy: boolean;
  onCancel: (reason: string) => void;
  onRate?: (rating: number) => Promise<boolean>;
}) {
  const [cancelling, setCancelling] = useState(false);
  const [reason, setReason] = useState("");
  const [rating, setRating] = useState<number | null>(null);
  const [rated, setRated] = useState(false);
  const tracking =
    ["matched", "en_route", "arriving", "in_progress"].includes(ride.status) &&
    ride.driver?.location
      ? freshTracking(ride.tracking)
      : null;
  const labels = {
    requested: "Finding your driver",
    matched: "Your driver accepted",
    en_route: "Your driver is on the way",
    no_show: "Trip ended: passenger did not arrive",
    arriving: "Your driver has arrived",
    in_progress: "You are on your way",
    completed: "Trip completed",
    cancelled: "Ride cancelled",
    expired: "No driver accepted this request",
  };
  return (
    <View style={[ui.card, { padding: 16, gap: 12 }]}>
      <Text accessibilityLiveRegion="polite" style={ui.h3}>
        {labels[ride.status]}
      </Text>
      {tracking && (
        <View
          style={{
            backgroundColor: "#082344",
            borderRadius: 20,
            padding: 18,
            gap: 8,
          }}
        >
          <View
            style={{
              flexDirection: "row",
              justifyContent: "space-between",
              gap: 12,
              flexWrap: "wrap",
            }}
          >
            <View>
              <Text style={{ color: "white", fontSize: 30, fontWeight: "800" }}>
                {formatEta(tracking.durationSeconds)}
              </Text>
              <Text style={{ color: "#C9D9EB" }}>
                {tracking.target === "pickup"
                  ? "to your pickup"
                  : "to your destination"}
              </Text>
            </View>
            <View>
              <Text style={{ color: "white", fontSize: 24, fontWeight: "700" }}>
                {formatDistance(tracking.distanceMeters)}
              </Text>
              <Text style={{ color: "#C9D9EB" }}>by road</Text>
            </View>
          </View>
          <Text style={{ color: "#C9D9EB", fontSize: 12 }}>
            Traffic-aware estimate · Google Maps
          </Text>
        </View>
      )}
      {!tracking &&
        ["matched", "en_route", "in_progress"].includes(ride.status) &&
        ride.driver?.location && (
          <Notice>
            Live location available · ETA temporarily unavailable.
          </Notice>
        )}
      <Text style={ui.body}>
        {services.find((s) => s.id === ride.category)?.name} ·{" "}
        {ride.pickup.name} to {ride.destination.name}
      </Text>
      {ride.status === "requested" && (
        <Text style={ui.small}>
          We are contacting the closest available driver, then trying the next
          driver if needed.
        </Text>
      )}
      {ride.driver && (
        <>
          <Text style={ui.h3}>{ride.driver.name}</Text>
          <Text style={ui.body}>
            {ride.driver.vehicle.colour} {ride.driver.vehicle.make}{" "}
            {ride.driver.vehicle.model} · {ride.driver.vehicle.plate}
          </Text>
          {!ride.driver.location &&
            ["matched", "en_route", "arriving", "in_progress"].includes(
              ride.status,
            ) && (
              <Notice>Waiting for your driver’s location to reconnect.</Notice>
            )}
        </>
      )}
      {["requested", "matched", "en_route", "arriving"].includes(ride.status) &&
        (cancelling ? (
          <View style={{ gap: 8 }}>
            <Text style={ui.body}>Why are you cancelling?</Text>
            {[
              "Driver too far away",
              "Changed plans",
              "Incorrect pickup location",
              "Safety concern",
            ].map((value) => (
              <Button
                key={value}
                label={value}
                secondary
                disabled={busy}
                onPress={() => setReason(value)}
              />
            ))}
            <TextInput
              accessibilityLabel="Cancellation reason"
              placeholder="Reason for cancellation"
              value={reason}
              onChangeText={setReason}
              maxLength={500}
              editable={!busy}
              style={[ui.card, { padding: 12 }]}
            />
            <Button
              label="Confirm cancellation"
              busy={busy}
              disabled={!reason.trim()}
              onPress={() => onCancel(reason.trim())}
            />
            <Button
              label="Keep ride"
              secondary
              disabled={busy}
              onPress={() => setCancelling(false)}
            />
          </View>
        ) : (
          <Button
            label="Cancel ride"
            secondary
            disabled={busy}
            onPress={() => setCancelling(true)}
          />
        ))}
      {ride.fare && (
        <View style={{ gap: 6 }}>
          <Text style={ui.h3}>{ride.fare.amount.toLocaleString()} FCFA</Text>
          <Text style={ui.body}>
            {(ride.fare.distanceMeters / 1000).toFixed(1)} km ·{" "}
            {ride.payment?.method === "flutterwave" ? "Flutterwave" : "Cash"}
          </Text>
          <Text style={ui.small}>
            {ride.payment?.method === "flutterwave"
              ? ride.status === "completed"
                ? ""
                : ride.payment.status === "void"
                  ? "No payment due"
                  : "Pay securely with Flutterwave after the trip."
              : ride.payment?.status === "received"
                ? "Cash received by driver"
                : ["cancelled", "expired", "no_show"].includes(ride.status)
                  ? "No payment due"
                  : ride.status === "completed"
                    ? "Pay your driver. Waiting for cash receipt confirmation."
                    : "Pay your driver after the trip."}
          </Text>
          {ride.payment?.method === "flutterwave" &&
            ride.status === "completed" && (
              <RidePayment key={ride.id} ride={ride} />
            )}
        </View>
      )}
      {ride.cancellation && (
        <Text style={ui.small}>
          Cancelled by {ride.cancellation.by}: {ride.cancellation.reason}
        </Text>
      )}
      {ride.status === "completed" &&
        onRate &&
        (ride.ratings?.passenger || rated ? (
          <Text style={ui.body}>Thank you for rating your driver.</Text>
        ) : (
          <View style={{ gap: 8 }}>
            <Text style={ui.h3}>Rate your driver</Text>
            <View style={{ flexDirection: "row", gap: 6, flexWrap: "wrap" }}>
              {[1, 2, 3, 4, 5].map((value) => (
                <Button
                  key={value}
                  label={`${value} ★`}
                  secondary={rating !== value}
                  disabled={busy}
                  onPress={() => setRating(value)}
                />
              ))}
            </View>
            <Button
              label="Submit rating"
              disabled={!rating}
              busy={busy}
              onPress={() => {
                if (rating)
                  void onRate(rating).then((ok) => {
                    if (ok) setRated(true);
                  });
              }}
            />
          </View>
        ))}
      {ride.status === "expired" && (
        <Text style={ui.body}>
          Choose an available category below to try again.
        </Text>
      )}
    </View>
  );
}
