"use server";

import { randomUUID } from "node:crypto";
import { cookies } from "next/headers";

import { getAppUrl } from "@/core/config/env-server";
import {
  browserProofCookie,
  browserProofTtlSeconds,
  signBrowserProof,
} from "../security/browser-proof";

import {
  executarCriacaoCadastroPublico,
  type CriarCadastroPublicoActionState,
} from "./cadastro-publico.submission";

export async function criarCadastroPublicoAction(
  input: unknown,
): Promise<CriarCadastroPublicoActionState> {
  return executarCriacaoCadastroPublico(input, {
    async orquestrar(serviceInput) {
      const { createCadastroPublicoRuntime } =
        await import("../services/runtime");
      return createCadastroPublicoRuntime().orquestrarCadastro.execute(
        serviceInput,
      );
    },
    requestIdFactory: randomUUID,
    async registrarNavegador(cadastroPendenteId) {
      (await cookies()).set(
        browserProofCookie,
        signBrowserProof(cadastroPendenteId),
        {
          httpOnly: true,
          sameSite: "lax",
          secure: new URL(getAppUrl()).protocol === "https:",
          path: "/",
          maxAge: browserProofTtlSeconds,
        },
      );
    },
  });
}
