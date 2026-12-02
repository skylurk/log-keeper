import "server-only";

/** Checks an email and password with Firebase Authentication. Returns null when they do not match. */
export async function verifyPassword(email: string, password: string) {
  const apiKey = process.env.FIREBASE_API_KEY;
  if (!apiKey) throw new Error("FIREBASE_API_KEY is not set.");
  const emulator = process.env.FIREBASE_AUTH_EMULATOR_HOST;
  const endpoint = emulator
    ? `http://${emulator}/identitytoolkit.googleapis.com`
    : "https://identitytoolkit.googleapis.com";
  const response = await fetch(
    `${endpoint}/v1/accounts:signInWithPassword?key=${encodeURIComponent(apiKey)}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password, returnSecureToken: true }),
      signal: AbortSignal.timeout(10_000),
      cache: "no-store",
    },
  );
  const result = await response.json();
  if (response.ok) return { uid: result.localId as string, idToken: result.idToken as string };
  const code = String(result.error?.message ?? "");
  const expected = [
    "INVALID_LOGIN_CREDENTIALS",
    "INVALID_PASSWORD",
    "EMAIL_NOT_FOUND",
    "INVALID_EMAIL",
    "USER_DISABLED",
    "TOO_MANY_ATTEMPTS_TRY_LATER",
  ];
  if (expected.some((known) => code.startsWith(known))) return null;
  throw new Error("Firebase Authentication rejected the sign-in request: " + code);
}
