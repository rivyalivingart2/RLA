import { randomBytes } from "node:crypto";
import { argon2id, argon2Verify } from "hash-wasm";

/** Section 11 of the plan: 16 to 200 characters. */
export const passwordLength = { min: 16, max: 200 } as const;

export function passwordProblem(password: string): "tooShort" | "tooLong" | undefined {
  if (password.length < passwordLength.min) return "tooShort";
  if (password.length > passwordLength.max) return "tooLong";
  return undefined;
}

/**
 * Turns a password into an argon2id hash for storing. The password itself is
 * never stored. The settings follow the OWASP minimum for argon2id.
 */
export function hashPassword(password: string): Promise<string> {
  return argon2id({ password, salt: randomBytes(16), parallelism: 1, iterations: 2, memorySize: 19_456, hashLength: 32, outputType: "encoded" });
}

export async function verifyPassword(password: string, hash: string): Promise<boolean> {
  try {
    return await argon2Verify({ password, hash });
  } catch {
    return false;
  }
}
