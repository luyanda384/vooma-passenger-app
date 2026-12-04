import { StyleSheet, Text, View } from "react-native";
import { dashboardStyles as d } from "./theme";

export function ScreenHeader({
  title,
  subtitle,
}: {
  title: string;
  subtitle: string;
}) {
  return (
    <View style={styles.hero}>
      <Text accessibilityRole="header" style={d.title}>
        {title}
      </Text>
      <Text style={styles.subtitle}>{subtitle}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  hero: {
    marginHorizontal: -14,
    paddingHorizontal: 22,
    paddingTop: 12,
    paddingBottom: 26,
    overflow: "hidden",
  },
  subtitle: { color: "#527193", fontSize: 16, lineHeight: 23, marginTop: 6 },
});
