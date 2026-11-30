import "server-only";

import { createHmac, timingSafeEqual } from "node:crypto";
import { z } from "zod";

import { getAuthRegistrationStepSecret } from "@/core/config/env-server";

export const browserProofCookie = "cifra-cadastro-navegador";
export const browserProofTtlSeconds = 24 * 60 * 60;
export const confirmationReceiptCookie = "cifra-cadastro-confirmado";
export const confirmationReceiptTtlSeconds = 10 * 60;

const uuid = z.uuid();

function sign(
  payload: string,
  purpose: "navegador" | "confirmacao" = "navegador",
): string {
  return createHmac("sha256", getAuthRegistrationStepSecret())
    .update(`cifra-os:cadastro:${purpose}:v1:${payload}`)
    .digest("base64url");
}

export function signConfirmationReceipt(
  cadastroPendenteId: string,
  authUserId: string,
  accessToken: string | undefined,
): string | undefined {
  try {
    // This token comes directly from the successful verifyOtp response.
    const encodedPayload = accessToken?.split(".")[1];
    if (!encodedPayload) return;
    const claims = JSON.parse(
      Buffer.from(encodedPayload, "base64url").toString(),
    );
    const sessionId = uuid.parse(claims.session_id);
    if (claims.sub !== authUserId) return;
    const expiresAt =
      Math.floor(Date.now() / 1000) + confirmationReceiptTtlSeconds;
    const payload = `${uuid.parse(cadastroPendenteId)}.${uuid.parse(authUserId)}.${sessionId}.${expiresAt}`;
    return `${payload}.${sign(payload, "confirmacao")}`;
  } catch {
    // An unavailable receipt cannot authorize the retry.
  }
}

export function readConfirmationReceipt(
  value: string | undefined,
  authUserId: string,
  sessionId: unknown,
): string | undefined {
  const match = value?.match(
    /^([0-9a-f-]{36})\.([0-9a-f-]{36})\.([0-9a-f-]{36})\.(\d{10})\.([\w-]{43})$/i,
  );
  if (!match) return;
  const [, id, subject, session, expiresAt, receivedSignature] = match;
  if (
    subject !== authUserId ||
    session !== sessionId ||
    Number(expiresAt) <= Date.now() / 1000
  )
    return;
  try {
    const expectedSignature = sign(
      `${id}.${subject}.${session}.${expiresAt}`,
      "confirmacao",
    );
    if (
      timingSafeEqual(
        Buffer.from(receivedSignature),
        Buffer.from(expectedSignature),
      )
    )
      return id;
  } catch {
    // Missing configuration leaves confirmation closed.
  }
}

export function signBrowserProof(cadastroPendenteId: string): string {
  const expiresAt = Math.floor(Date.now() / 1000) + browserProofTtlSeconds;
  const payload = `${uuid.parse(cadastroPendenteId)}.${expiresAt}`;
  return `${payload}.${sign(payload)}`;
}

export function readBrowserProof(value?: string): string | undefined {
  const match = value?.match(/^([0-9a-f-]{36})\.(\d{10})\.([\w-]{43})$/i);
  if (!match) return;

  const [, id, expiresAt, receivedSignature] = match;
  if (!uuid.safeParse(id).success || Number(expiresAt) <= Date.now() / 1000) {
    return;
  }

  try {
    const expectedSignature = sign(`${id}.${expiresAt}`);
    if (
      timingSafeEqual(
        Buffer.from(receivedSignature),
        Buffer.from(expectedSignature),
      )
    ) {
      return id;
    }
  } catch {
    // Missing configuration leaves confirmation closed.
  }
}
