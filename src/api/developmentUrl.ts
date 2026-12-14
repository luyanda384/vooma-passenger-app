// Native localhost means the phone. For local Expo development, use the
// bundler's LAN host when the API is explicitly configured on localhost.
export function developmentApiUrl(
  value: string,
  options: { development: boolean; native: boolean; hostUri?: string | null },
): string {
  if (!options.development || !options.native || !options.hostUri) return value;
  const url = new URL(value);
  if (
    url.protocol !== "http:" ||
    !["localhost", "127.0.0.1"].includes(url.hostname)
  )
    return value;
  const host = new URL(`http://${options.hostUri}`).hostname;
  // Expo tunnels expose Metro only, not the API. Never redirect credentials
  // to a public tunnel host or replace an explicitly configured remote API.
  if (
    !/^(10\.\d+\.\d+\.\d+|192\.168\.\d+\.\d+|172\.(1[6-9]|2\d|3[01])\.\d+\.\d+)$/.test(
      host,
    )
  )
    return value;
  url.hostname = host;
  return url.toString();
}
