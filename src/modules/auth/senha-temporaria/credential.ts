import { createHmac, randomInt, timingSafeEqual } from "node:crypto";

import { getAuthTemporaryPasswordHmacSecret } from "@/core/config/env-server";

const UPPER = "ABCDEFGHJKLMNPQRSTUVWXYZ";
const LOWER = "abcdefghijkmnopqrstuvwxyz";
const DIGITS = "23456789";
const SYMBOLS = "!@#$%&*+-_";
const GROUPS = [UPPER, LOWER, DIGITS, SYMBOLS] as const;
const ALPHABET = GROUPS.join("");

export function generateTemporaryPassword(): string {
  const characters = GROUPS.map((group) => group[randomInt(group.length)]);
  while (characters.length < 20) {
    characters.push(ALPHABET[randomInt(ALPHABET.length)]);
  }
  for (let index = characters.length - 1; index > 0; index -= 1) {
    const other = randomInt(index + 1);
    [characters[index], characters[other]] = [
      characters[other],
      characters[index],
    ];
  }
  return characters.join("");
}

export class TemporaryPasswordHmac {
  constructor(
    private readonly secretProvider: () => Buffer = getAuthTemporaryPasswordHmacSecret,
  ) {}

  digest(password: string): string {
    return createHmac("sha256", this.secretProvider())
      .update(`temporary-password:${password}`, "utf8")
      .digest("hex");
  }

  digestIdentifier(value: string): string {
    return createHmac("sha256", this.secretProvider())
      .update(`temporary-rate:${value}`, "utf8")
      .digest("hex");
  }

  verify(password: string, expectedHex: string): boolean {
    const actual = Buffer.from(this.digest(password), "hex");
    if (!/^[a-f0-9]{64}$/.test(expectedHex)) return false;
    return timingSafeEqual(actual, Buffer.from(expectedHex, "hex"));
  }
}
