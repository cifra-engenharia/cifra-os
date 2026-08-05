import { ResultadoTentativaCadastroPublico } from "@/generated/prisma/client";

import type {
  ConsultaFuncionarioInput,
  ConsultaFuncionarioOutput,
} from "../domain/types";
import type { CadastroPublicoRepository } from "../repositories/cadastro-publico.repository";
import { maskEmployeeName } from "../security/normalization";
import { ConsumirRateLimitCadastroPublicoService } from "./rate-limit.service";

export class ConsultarFuncionarioCadastroPublicoService {
  constructor(
    private readonly repository: CadastroPublicoRepository,
    private readonly rateLimitService: ConsumirRateLimitCadastroPublicoService,
  ) {}

  async execute(
    input: ConsultaFuncionarioInput,
  ): Promise<ConsultaFuncionarioOutput> {
    const rateLimit = await this.rateLimitService.execute(input);

    if (rateLimit.resultado !== ResultadoTentativaCadastroPublico.PERMITIDA) {
      return {
        status: "BLOQUEADO",
        resultado: rateLimit.resultado,
      };
    }

    return this.repository.withTransaction(async (transaction) => {
      const funcionario = await transaction.findFuncionarioByCpf(
        rateLimit.cpfNormalizado,
      );

      if (
        !funcionario ||
        !funcionario.possuiVinculoAtivo ||
        funcionario.possuiUsuario
      ) {
        return { status: "NAO_ELEGIVEL" };
      }

      return {
        status: "ELEGIVEL",
        funcionarioId: funcionario.id,
        nomeMascarado: maskEmployeeName(funcionario.nome),
      };
    });
  }
}
