import { useEffect, useRef, useState } from "react";
import { Text, View } from "react-native";
import * as WebBrowser from "expo-web-browser";
import { useAuth } from "../state/AuthProvider";
import { paymentsApi } from "../api/payments";
import { Button, Notice, ui } from "../ui/components";
import type { LiveRide } from "../api/rides";

export function RidePayment({ ride }: { ride: LiveRide }) {
  const { session } = useAuth();
  const token = session?.accessToken;
  const authority = useRef(token);
  authority.current = token;
  const alive = useRef(true),
    locked = useRef(false);
  const [paid, setPaid] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);
  async function perform(checkout: boolean) {
    if (!token || locked.current) return;
    locked.current = true;
    setBusy(true);
    setError("");
    setMessage("");
    const current = () => alive.current && authority.current === token;
    try {
      let result = await paymentsApi.request(
        token,
        ride.id,
        checkout ? "checkout" : "verify",
      );
      if (!current()) return;
      if (checkout && result.status === "due") {
        await WebBrowser.openBrowserAsync(result.url!);
        if (!current()) return;
        // Dismissal or a successful-looking redirect is never proof of payment.
        result = await paymentsApi.request(token, ride.id, "verify");
      }
      if (!current()) return;
      setPaid(result.status === "received");
      if (result.status !== "received")
        setMessage(
          "Payment is not confirmed yet. If you have paid, check the payment status again before retrying checkout.",
        );
    } catch (cause) {
      if (current())
        setError(
          cause instanceof Error
            ? cause.message
            : "Could not verify your payment. Please try again.",
        );
    } finally {
      locked.current = false;
      if (current()) setBusy(false);
    }
  }
  if (ride.payment?.status === "received" || paid)
    return <Text style={ui.body}>Flutterwave payment confirmed</Text>;
  return (
    <View style={{ gap: 8 }}>
      <Text style={ui.small}>
        Pay securely by card or mobile money. Do not pay the driver in cash for
        this trip.
      </Text>
      {!!error && <Notice error>{error}</Notice>}
      {!!message && <Notice>{message}</Notice>}
      <Button
        label="Pay with Flutterwave"
        busy={busy}
        onPress={() => void perform(true)}
      />
      <Button
        label="Check payment status"
        secondary
        disabled={busy}
        onPress={() => void perform(false)}
      />
    </View>
  );
}
