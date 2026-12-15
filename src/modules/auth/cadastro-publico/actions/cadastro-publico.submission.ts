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
    nome: z
      .string()
      .trim()
      .min(1)
      .max(200)
      .transform((value) => value.replace(/\s+/g, " ").normalize("NFKC")),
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
    const { nome, email, senha, ufLotacao } = credentialsSchema.parse(input);
    const result = await dependencies.orquestrar({
      nome,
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
