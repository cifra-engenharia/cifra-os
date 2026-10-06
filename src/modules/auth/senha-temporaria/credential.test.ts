import { describe, expect, it } from "vitest";

import { generateTemporaryPassword, TemporaryPasswordHmac } from "./credential";

describe("credencial temporária", () => {
  it("gera 20 caracteres dos quatro grupos sem caracteres ambíguos", () => {
    for (let index = 0; index < 100; index += 1) {
      const password = generateTemporaryPassword();
      expect(password).toHaveLength(20);
      expect(password).toMatch(/[A-HJ-NP-Z]/);
      expect(password).toMatch(/[a-km-z]/);
      expect(password).toMatch(/[2-9]/);
      expect(password).toMatch(/[!@#$%&*+\-_]/);
      expect(password).not.toMatch(/[0OIl1]/);
    }
  });

  it("persiste apenas HMAC e compara de forma segura", () => {
    const hmac = new TemporaryPasswordHmac(() => Buffer.alloc(32, 17));
    const password = generateTemporaryPassword();
    const digest = hmac.digest(password);
    expect(digest).toMatch(/^[a-f0-9]{64}$/);
    expect(digest).not.toContain(password);
    expect(hmac.verify(password, digest)).toBe(true);
    expect(hmac.verify(`${password}x`, digest)).toBe(false);
    expect(hmac.verify(password, "broken")).toBe(false);
  });
});
