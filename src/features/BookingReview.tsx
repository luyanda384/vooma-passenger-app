import { useEffect, useState } from "react";
import { ActivityIndicator, Pressable, Text, View } from "react-native";
import { ridesApi, type RideQuote } from "../api/rides";
import type { Place, ServiceId } from "../domain/passenger";
import { services } from "../domain/passenger";
import { useAuth } from "../state/AuthProvider";
import { Button, Notice, Sheet, ui } from "../ui/components";

export function BookingReview({
  input,
  busy,
  error,
  onClose,
  onConfirm,
}: {
  input: { pickup: Place; destination: Place; category: ServiceId };
  busy: boolean;
  error: string;
  onClose: () => void;
  onConfirm: (quoteToken: string, method: "cash" | "flutterwave") => void;
}) {
  const { session } = useAuth();
  const [quote, setQuote] = useState<RideQuote | null>(null);
  const [failure, setFailure] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [method, setMethod] = useState<"cash" | "flutterwave" | null>(null);
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  useEffect(() => {
    if (!session?.accessToken) return;
    const controller = new AbortController();
    setQuote(null);
    setFailure("");
    setMethod(null);
    void ridesApi
      .quote(session.accessToken, input, controller.signal)
      .then((value) => {
        if (!controller.signal.aborted) setQuote(value);
      })
      .catch((cause) => {
        if (!controller.signal.aborted)
          setFailure(
            cause instanceof Error
              ? cause.message
              : "Could not calculate your fare.",
          );
      });
    return () => controller.abort();
  }, [session?.accessToken, input, attempt]);
  const expired = !!quote && now >= quote.expiresAt;
  return (
    <Sheet visible title="Review your ride" onClose={onClose}>
      <View style={{ gap: 14 }}>
        <Text style={ui.h3}>
          {services.find((s) => s.id === input.category)?.name}
        </Text>
        <Text style={ui.body}>
          From: {input.pickup.address || input.pickup.name}
        </Text>
        <Text style={ui.body}>
          To: {input.destination.address || input.destination.name}
        </Text>
        {!quote && !failure && (
          <ActivityIndicator accessibilityLabel="Calculating your fare" />
        )}
        {quote && (
          <>
            <Text style={ui.h2}>{quote.fare.amount.toLocaleString()} FCFA</Text>
            <Text style={ui.body}>
              {(quote.fare.distanceMeters / 1000).toFixed(1)} km · about{" "}
              {Math.max(1, Math.ceil(quote.fare.durationSeconds / 60))} min
            </Text>
            <Text style={ui.small}>
              {quote.fare.ratePerKm} FCFA/km · Fare fixed for this route when
              you confirm.
            </Text>
            <Text style={ui.h3}>Payment method</Text>
            <Pressable
              accessibilityRole="radio"
              accessibilityLabel="Pay cash to driver"
              accessibilityState={{
                checked: method === "cash",
                disabled: busy,
              }}
              disabled={busy}
              onPress={() => setMethod("cash")}
              style={[ui.card, { padding: 14 }]}
            >
              <Text style={ui.body}>
                {method === "cash" ? "●" : "○"} Cash — pay your driver after the
                trip
              </Text>
            </Pressable>
            {quote.paymentMethods.includes("flutterwave") && (
              <Pressable
                accessibilityRole="radio"
                accessibilityLabel="Pay by card or mobile money"
                accessibilityState={{
                  checked: method === "flutterwave",
                  disabled: busy,
                }}
                disabled={busy}
                onPress={() => setMethod("flutterwave")}
                style={[ui.card, { padding: 14 }]}
              >
                <Text style={ui.body}>
                  {method === "flutterwave" ? "●" : "○"} Card or mobile money —
                  pay securely with Flutterwave after the trip
                </Text>
              </Pressable>
            )}
          </>
        )}
        {!!(failure || error) && <Notice error>{failure || error}</Notice>}
        {expired && (
          <Notice>
            Your quote expired. Refresh the fare before confirming.
          </Notice>
        )}
        {(failure || expired) && (
          <Button
            label="Refresh fare"
            secondary
            disabled={busy}
            onPress={() => setAttempt((n) => n + 1)}
          />
        )}
        <Button
          label="Confirm and request driver"
          busy={busy}
          disabled={!quote || !method || expired || !!failure}
          onPress={() => {
            if (quote && method && Date.now() < quote.expiresAt)
              onConfirm(quote.quoteToken, method);
          }}
        />
      </View>
    </Sheet>
  );
}
