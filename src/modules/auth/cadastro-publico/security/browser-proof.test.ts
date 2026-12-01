import { afterEach, describe, expect, it, vi } from "vitest";

import {
  browserProofTtlSeconds,
  readBrowserProof,
  readConfirmationReceipt,
  signBrowserProof,
  signConfirmationReceipt,
} from "./browser-proof";

vi.mock("@/core/config/env-server", () => ({
  getAuthRegistrationStepSecret: () => Buffer.alloc(32, 42),
}));

const id = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const otherId = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";

afterEach(() => {
  vi.useRealTimers();
});

describe("prova do navegador do cadastro", () => {
  it("aceita somente a pendência coberta pela assinatura", () => {
    const proof = signBrowserProof(id);
    expect(readBrowserProof(proof)).toBe(id);
    expect(readBrowserProof(proof.replace(id, otherId))).toBeUndefined();
    expect(readBrowserProof()).toBeUndefined();
  });

  it("recusa a prova vencida mesmo se o cookie ainda for enviado", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-11-30T12:00:00.000Z"));
    const proof = signBrowserProof(id);
    vi.advanceTimersByTime(browserProofTtlSeconds * 1000);
    expect(readBrowserProof(proof)).toBeUndefined();
  });

  it("recupera somente a sessão devolvida na confirmação", () => {
    const sessionId = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
    const claims = Buffer.from(
      JSON.stringify({ sub: otherId, session_id: sessionId }),
    ).toString("base64url");
    const receipt = signConfirmationReceipt(
      id,
      otherId,
      `header.${claims}.signature`,
    );

    expect(readConfirmationReceipt(receipt, otherId, sessionId)).toBe(id);
    expect(readConfirmationReceipt(receipt, otherId, id)).toBeUndefined();
    expect(readConfirmationReceipt(receipt, id, sessionId)).toBeUndefined();
    expect(
      readConfirmationReceipt(signBrowserProof(id), otherId, sessionId),
    ).toBeUndefined();
  });
});
