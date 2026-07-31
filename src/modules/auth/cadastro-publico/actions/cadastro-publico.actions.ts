"use server";

import { randomUUID } from "node:crypto";

import { headers } from "next/headers";
import { z } from "zod";

import type {
  ConsultaFuncionarioOutput,
  OrquestrarCadastroPublicoOutput,
} from "../domain/types";
import { extractCadastroPublicoRequestIp } from "../http/request-ip";
import { CadastroPublicoStepToken } from "../security/registration-step-token";

const GENERIC_ERROR =
  "Não foi possível continuar o cadastro. Confira os dados ou procure o setor responsável.";

const cpfSchema = z.object({
  cpf: z
    .string()
    .trim()
    .transform((value) => value.replace(/\D/g, ""))
    .refine((value) => /^\d{11}$/.test(value)),
});

const credentialsSchema = z
  .object({
    vinculoTemporario: z.string().trim().min(1).max(2_048),
    email: z
      .string()
      .trim()
      .transform((value) => value.toLowerCase())
      .pipe(z.email())
      .refine((value) => value.endsWith("@cifraengenharia.com.br")),
    senha: z.string().min(8),
    confirmarSenha: z.string().min(8),
  })
  .refine((value) => value.senha === value.confirmarSenha, {
    path: ["confirmarSenha"],
  });

export type ConsultarCadastroPublicoActionState =
  | { status: "ERRO"; mensagem: string }
  | {
      status: "ELEGIVEL";
      nomeMascarado: string;
      vinculoTemporario: string;
    };

export type CriarCadastroPublicoActionState =
  { status: "ERRO"; mensagem: string } | { status: "SUCESSO" };

type ConsultarFuncionario = (input: {
  cpf: string;
  ip: string;
  requestId: string;
}) => Promise<ConsultaFuncionarioOutput>;

type OrquestrarCadastro = (input: {
  funcionarioId: string;
  email: string;
  senha: string;
  requestId: string;
}) => Promise<OrquestrarCadastroPublicoOutput>;

type ConsultaDependencies = {
  headers: Headers;
  consultar: ConsultarFuncionario;
  stepToken: CadastroPublicoStepToken;
  requestIdFactory(): string;
};

type CadastroDependencies = {
  orquestrar: OrquestrarCadastro;
  stepToken: CadastroPublicoStepToken;
  requestIdFactory(): string;
};

export async function executarConsultaCadastroPublico(
  input: unknown,
  dependencies: ConsultaDependencies,
): Promise<ConsultarCadastroPublicoActionState> {
  try {
    const parsed = cpfSchema.parse(input);
    const ip = extractCadastroPublicoRequestIp(dependencies.headers);
    const requestId = dependencies.requestIdFactory();
    const result = await dependencies.consultar({
      cpf: parsed.cpf,
      ip,
      requestId,
    });

    if (result.status !== "ELEGIVEL") {
      return { status: "ERRO", mensagem: GENERIC_ERROR };
    }

    return {
      status: "ELEGIVEL",
      nomeMascarado: result.nomeMascarado,
      vinculoTemporario: dependencies.stepToken.emitir({
        funcionarioId: result.funcionarioId,
        consultaRequestId: requestId,
      }),
    };
  } catch {
    return { status: "ERRO", mensagem: GENERIC_ERROR };
  }
}

export async function executarCriacaoCadastroPublico(
  input: unknown,
  dependencies: CadastroDependencies,
): Promise<CriarCadastroPublicoActionState> {
  let senha: string | undefined;

  try {
    const parsed = credentialsSchema.parse(input);
    senha = parsed.senha;
    const vinculo = dependencies.stepToken.verificar(parsed.vinculoTemporario);

    await dependencies.orquestrar({
      funcionarioId: vinculo.funcionarioId,
      email: parsed.email,
      senha,
      requestId: dependencies.requestIdFactory(),
    });

    return { status: "SUCESSO" };
  } catch {
    return { status: "ERRO", mensagem: GENERIC_ERROR };
  } finally {
    senha = undefined;
  }
}

export async function consultarFuncionarioCadastroPublicoAction(
  input: unknown,
): Promise<ConsultarCadastroPublicoActionState> {
  const [{ createCadastroPublicoRuntime }, requestHeaders] = await Promise.all([
    import("../services/runtime"),
    headers(),
  ]);
  const runtime = createCadastroPublicoRuntime();

  return executarConsultaCadastroPublico(input, {
    headers: requestHeaders,
    consultar: (serviceInput) =>
      runtime.consultarFuncionario.execute(serviceInput),
    stepToken: new CadastroPublicoStepToken(),
    requestIdFactory: randomUUID,
  });
}

export async function criarCadastroPublicoAction(
  input: unknown,
): Promise<CriarCadastroPublicoActionState> {
  const { createCadastroPublicoRuntime } = await import("../services/runtime");
  const runtime = createCadastroPublicoRuntime();

  return executarCriacaoCadastroPublico(input, {
    orquestrar: (serviceInput) =>
      runtime.orquestrarCadastro.execute(serviceInput),
    stepToken: new CadastroPublicoStepToken(),
    requestIdFactory: randomUUID,
  });
}
