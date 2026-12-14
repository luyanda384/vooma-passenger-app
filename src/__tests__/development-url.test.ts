import { developmentApiUrl } from "../api/developmentUrl";

const local = {
  development: true,
  native: true,
  hostUri: "192.168.8.145:8082",
};

test("native development follows the Expo computer and keeps the API port", () => {
  expect(developmentApiUrl("http://localhost:4000", local)).toBe(
    "http://192.168.8.145:4000/",
  );
  expect(
    developmentApiUrl("http://127.0.0.1:4000", {
      ...local,
      hostUri: "10.0.0.20:8081",
    }),
  ).toBe("http://10.0.0.20:4000/");
});

test.each([
  { ...local, development: false },
  { ...local, native: false },
  { ...local, hostUri: null },
  { ...local, hostUri: "example.exp.direct:8082" },
])("leaves production, web and non-LAN hosts unchanged: %j", (options) => {
  expect(developmentApiUrl("http://localhost:4000", options)).toBe(
    "http://localhost:4000",
  );
});

test.each([
  "https://api.vooma.example",
  "http://192.168.8.50:4000",
  "https://localhost:4000",
])("preserves an explicit API server: %s", (url) => {
  expect(developmentApiUrl(url, local)).toBe(url);
});
