import { SignJWT, jwtVerify } from "jose";

export const SESSION_COOKIE_NAME = "ummah_spendings_session";
export const SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * 30; // 30 days

export interface SessionPayload {
  username: string;
  role: "admin";
}

function getJwtSecret(): Uint8Array {
  const secret =
    process.env.JWT_SECRET ||
    "ummah-spendings-local-fallback-secret-change-in-vercel-32chars";
  return new TextEncoder().encode(secret);
}

export function verifyStaticCredentials(
  username: string,
  password: string
): boolean {
  const expectedUsername = (process.env.ADMIN_USERNAME || "admin").trim();
  const expectedPassword = process.env.ADMIN_PASSWORD || "UMMAHCBT";

  // Allow case-insensitive username (mobile keyboards often auto-capitalize "Admin")
  const normalizedInputUser = username.trim().toLowerCase();
  const normalizedExpectedUser = expectedUsername.toLowerCase();

  return (
    normalizedInputUser === normalizedExpectedUser &&
    password === expectedPassword
  );
}

export async function signSessionToken(username: string): Promise<string> {
  return new SignJWT({ username, role: "admin" })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(`${SESSION_MAX_AGE_SECONDS}s`)
    .sign(getJwtSecret());
}

export async function verifySessionToken(
  token: string
): Promise<SessionPayload | null> {
  try {
    const { payload } = await jwtVerify(token, getJwtSecret());
    if (typeof payload.username === "string" && payload.role === "admin") {
      return { username: payload.username, role: "admin" };
    }
    return null;
  } catch {
    return null;
  }
}
