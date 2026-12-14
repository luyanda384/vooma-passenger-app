import { ApiError, createPassengerApi } from "../api/passenger";

const api = createPassengerApi(() => "https://api.example.test");
const originalFetch = global.fetch;
afterEach(() => { global.fetch = originalFetch; });

test("a rejected password login remains unauthorized and gives password-specific guidance", async () => {
  global.fetch = jest.fn(async () => ({ ok: false, status: 401 })) as unknown as typeof fetch;
  const failure = await api.login("passenger@example.test", "wrong-password").catch(error => error);
  expect(failure).toBeInstanceOf(ApiError);
  expect(failure.status).toBe(401);
  expect(failure.message).toContain("Check your email and password");
  expect(failure.message).not.toContain("verification code");
});

test("verification failures and expired sessions retain distinct recovery guidance", async () => {
  global.fetch = jest.fn(async () => ({ ok: false, status: 401 })) as unknown as typeof fetch;
  await expect(api.verify("expired-challenge", "123456")).rejects.toThrow("Use the latest code, or start signup again.");
  await expect(api.current("expired-session")).rejects.toThrow("Your session expired. Sign in again.");
});
