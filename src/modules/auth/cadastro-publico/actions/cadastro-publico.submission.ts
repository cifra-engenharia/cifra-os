import { z } from "zod";
import { ufsLotacao } from "@/core/lotacao/estados";

import type {
  OrquestrarCadastroPublicoInput,
  OrquestrarCadastroPublicoOutput,
} from "../domain/types";

const GENERIC_ERROR =
  "Não foi possível continuar o cadastro. Confira os dados ou procure o setor responsável.";

const credentialsSchema = z
  .strictObject({
    email: z
      .string()
      .trim()
      .toLowerCase()
      .pipe(z.email().max(320).endsWith("@cifraengenharia.com.br")),
    senha: z.string().min(8),
    confirmarSenha: z.string().min(8),
    ufLotacao: z.enum(ufsLotacao),
  })
  .refine((value) => value.senha === value.confirmarSenha, {
    path: ["confirmarSenha"],
  });

export type CriarCadastroPublicoActionState =
  { status: "ERRO"; mensagem: string } | { status: "SUCESSO" };

type CadastroDependencies = {
  orquestrar(
    input: OrquestrarCadastroPublicoInput,
  ): Promise<OrquestrarCadastroPublicoOutput>;
  requestIdFactory(): string;
  registrarNavegador?(cadastroPendenteId: string): Promise<void>;
};

export async function executarCriacaoCadastroPublico(
  input: unknown,
  dependencies: CadastroDependencies,
): Promise<CriarCadastroPublicoActionState> {
  try {
    const { email, senha, ufLotacao } = credentialsSchema.parse(input);
    const result = await dependencies.orquestrar({
      email,
      senha,
      ufLotacao,
      requestId: dependencies.requestIdFactory(),
    });
    if (result.cadastroCriadoId) {
      await dependencies.registrarNavegador?.(result.cadastroCriadoId);
    }
    return { status: "SUCESSO" };
  } catch {
    return { status: "ERRO", mensagem: GENERIC_ERROR };
  }
}
