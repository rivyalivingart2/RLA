import { createHash, randomBytes } from "node:crypto";

/** A long random secret for a login session or a one-time password link. */
export function newToken(): string {
  return randomBytes(32).toString("base64url");
}

/** What is stored in the database for a token: its hash, so a copy of the database cannot be used to log in. */
export function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}
