import { ResultadoTentativaCadastroPublico } from "@/generated/prisma/client";

import { CadastroPublicoError } from "../domain/errors";
import type { RateLimitInput, RateLimitOutput } from "../domain/types";
import type {
  CadastroPublicoRepository,
  TentativaCadastroRecord,
} from "../repositories/cadastro-publico.repository";
import { CadastroPublicoHmac } from "../security/hmac";
import { validateUuid } from "./validation";

const IP_LIMIT = 5;
const CPF_LIMIT = 3;

function resolveResult(
  allowedByIp: number,
  allowedByCpf: number,
): ResultadoTentativaCadastroPublico {
  const ipBlocked = allowedByIp >= IP_LIMIT;
  const cpfBlocked = allowedByCpf >= CPF_LIMIT;

  if (ipBlocked && cpfBlocked) {
    return ResultadoTentativaCadastroPublico.BLOQUEADA_LIMITE_IP_E_CPF;
  }

  if (ipBlocked) {
    return ResultadoTentativaCadastroPublico.BLOQUEADA_LIMITE_IP;
  }

  if (cpfBlocked) {
    return ResultadoTentativaCadastroPublico.BLOQUEADA_LIMITE_CPF;
  }

  return ResultadoTentativaCadastroPublico.PERMITIDA;
}

function validateIdempotentAttempt(
  attempt: TentativaCadastroRecord,
  ipHmac: string,
  cpfHmac: string,
): TentativaCadastroRecord {
  if (attempt.ipHmac !== ipHmac || attempt.cpfHmac !== cpfHmac) {
    throw new CadastroPublicoError("REQUEST_ID_CONFLITANTE");
  }

  return attempt;
}

export class ConsumirRateLimitCadastroPublicoService {
  constructor(
    private readonly repository: CadastroPublicoRepository,
    private readonly hmac: CadastroPublicoHmac = new CadastroPublicoHmac(),
  ) {}

  async execute(input: RateLimitInput): Promise<RateLimitOutput> {
    const requestId = validateUuid(input.requestId);
    const ip = this.hmac.hashIp(input.ip);
    const cpf = this.hmac.hashCpf(input.cpf);

    return this.repository.withTransaction(async (transaction) => {
      await transaction.acquireAdvisoryLocks([
        `cadastro-publico:cpf:${cpf.hmac}`,
        `cadastro-publico:ip:${ip.hmac}`,
      ]);

      const existing = await transaction.findAttemptByRequestId(requestId);

      if (existing) {
        const attempt = validateIdempotentAttempt(existing, ip.hmac, cpf.hmac);

        return {
          requestId,
          resultado: attempt.resultado,
          reutilizada: true,
          cpfNormalizado: cpf.normalized,
        };
      }

      const [allowedByIp, allowedByCpf] = await Promise.all([
        transaction.countAllowedByIpInLast15Minutes(ip.hmac),
        transaction.countAllowedByCpfInLast24Hours(cpf.hmac),
      ]);
      const resultado = resolveResult(allowedByIp, allowedByCpf);
      const created = await transaction.createAttemptIfAbsent({
        requestId,
        ipHmac: ip.hmac,
        cpfHmac: cpf.hmac,
        resultado,
      });

      if (created) {
        return {
          requestId,
          resultado: created.resultado,
          reutilizada: false,
          cpfNormalizado: cpf.normalized,
        };
      }

      const competingAttempt =
        await transaction.findAttemptByRequestId(requestId);

      if (!competingAttempt) {
        throw new CadastroPublicoError("REQUEST_ID_CONFLITANTE");
      }

      const attempt = validateIdempotentAttempt(
        competingAttempt,
        ip.hmac,
        cpf.hmac,
      );

      return {
        requestId,
        resultado: attempt.resultado,
        reutilizada: true,
        cpfNormalizado: cpf.normalized,
      };
    });
  }
}
