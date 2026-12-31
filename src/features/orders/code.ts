import { randomInt } from "node:crypto";

// No 0, 1, I or O, so a code read aloud or copied by hand is not mistaken.
const alphabet = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";
const block = () => Array.from({ length: 5 }, () => alphabet[randomInt(alphabet.length)]).join("");

/**
 * A new order ID such as RLA-7KQ4M-X2PDB. Ten random characters out of 32
 * give about a thousand million million possibilities, so the receipt's
 * address cannot be guessed.
 */
export function newOrderCode(): string {
  return `RLA-${block()}-${block()}`;
}

export function isOrderCode(value: string): boolean {
  return /^RLA-[2-9A-HJ-NP-Z]{5}-[2-9A-HJ-NP-Z]{5}$/.test(value);
}
