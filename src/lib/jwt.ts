import { SignJWT, jwtVerify } from "jose";
import type { Role } from "@/generated/prisma/enums";
import { env } from "./env";

interface JwtPayload {
  userId: number;
  role: Role;
}

function getSecret(): Uint8Array {
  return new TextEncoder().encode(env.server.JWT_SECRET);
}

export async function signToken(payload: JwtPayload): Promise<string> {
  return new SignJWT({ userId: payload.userId, role: payload.role })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("24h")
    .sign(getSecret());
}

export async function verifyToken(token: string): Promise<JwtPayload | null> {
  try {
    const { payload } = await jwtVerify(token, getSecret());
    return payload as unknown as JwtPayload;
  } catch {
    return null;
  }
}
