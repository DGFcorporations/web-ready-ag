import * as jose from "jose";
import { env } from "../lib/env";

const JWT_ALG = "HS256";
const ISSUER = "web-ready-ag";

function secretKey() {
  if (env.sessionSecret.length < 32) {
    throw new Error("SESSION_SECRET must be at least 32 characters.");
  }
  return new TextEncoder().encode(env.sessionSecret);
}

export async function signSessionToken(userId: number): Promise<string> {
  return new jose.SignJWT({})
    .setProtectedHeader({ alg: JWT_ALG })
    .setSubject(String(userId))
    .setIssuer(ISSUER)
    .setIssuedAt()
    .setExpirationTime("7 days")
    .sign(secretKey());
}

export async function verifySessionToken(token: string): Promise<number | null> {
  if (!token) return null;
  try {
    const { payload } = await jose.jwtVerify(token, secretKey(), {
      algorithms: [JWT_ALG],
      issuer: ISSUER,
    });
    const id = Number(payload.sub);
    return Number.isInteger(id) && id > 0 ? id : null;
  } catch {
    return null;
  }
}
