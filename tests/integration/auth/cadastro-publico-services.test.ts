import { randomInt, randomUUID } from "node:crypto";

import {
  CodigoFalhaCadastroPendente,
  ResultadoTentativaCadastroPublico,
  StatusCadastroPendente,
  StatusUsuario,
  TipoUsuario,
} from "@/generated/prisma/client";
import { prismaTest } from "@/core/database/prisma-test";
import { PrismaCadastroPublicoRepository } from "@/modules/auth/cadastro-publico/repositories/cadastro-publico.repository";
import { CadastroPublicoHmac } from "@/modules/auth/cadastro-publico/security/hmac";
import { ConsultarFuncionarioCadastroPublicoService } from "@/modules/auth/cadastro-publico/services/consultar-funcionario.service";
import { GerenciarPendenciaCadastroPublicoService } from "@/modules/auth/cadastro-publico/services/gerenciar-pendencia.service";
import { ConsumirRateLimitCadastroPublicoService } from "@/modules/auth/cadastro-publico/services/rate-limit.service";
import { TransicionarCadastroPendenteService } from "@/modules/auth/cadastro-publico/services/transicionar-cadastro.service";
import { beforeEach, afterAll, afterEach, describe, expect, it } from "vitest";

let initialUsers = 0;
let initialAdmins = 0;
beforeEach(async () => {
  initialUsers = await prismaTest.usuario.count();
  initialAdmins = await prismaTest.usuario.count({
    where: { tipoUsuario: "ADMIN" },
  });
});
import {
  createFuncionarioPessoaData,
  createVinculoFuncionarioData,
} from "../funcionario-fixtures";

const repository = new PrismaCadastroPublicoRepository(prismaTest);
const hmac = new CadastroPublicoHmac(() => Buffer.alloc(32, 0x5a));
const rateLimitService = new ConsumirRateLimitCadastroPublicoService(
  repository,
  hmac,
);
const consultarFuncionarioService =
  new ConsultarFuncionarioCadastroPublicoService(repository, rateLimitService);
const gerenciarPendenciaService = new GerenciarPendenciaCadastroPublicoService(
  repository,
);
const transicionarCadastroService = new TransicionarCadastroPendenteService(
  repository,
);

const trackedRequestIds = new Set<string>();
const trackedPendingIds = new Set<string>();
const trackedUserIds = new Set<string>();
const trackedEmployeeIds = new Set<string>();

function createCpf(): string {
  return randomInt(10_000_000_000, 99_999_999_999).toString();
}

function createIp(suffix = 1): string {
  const block = randomInt(1, 65_535).toString(16);

  return `2001:db8:${block}::${suffix}`;
}

function createEmail(): string {
  return `it-cadastro-${randomUUID()}@cifraengenharia.com.br`;
}

function createRequestId(): string {
  const requestId = randomUUID();
  trackedRequestIds.add(requestId);

  return requestId;
}

async function createEmployee(options?: {
  active?: boolean;
  name?: string;
  cpf?: string;
}) {
  const employee = await prismaTest.funcionario.create({
    data: {
      ...createFuncionarioPessoaData(),
      nome: options?.name ?? "Danilo Souza Brun",
      cpf: options?.cpf ?? createCpf(),
      vinculos: {
        create: {
          ...createVinculoFuncionarioData(),
          dataDesligamento:
            options?.active === false
              ? new Date("2026-01-31T00:00:00.000Z")
              : null,
        },
      },
    },
  });
  trackedEmployeeIds.add(employee.id);

  return employee;
}

async function createLocalUser(
  employeeId: string,
  status: StatusUsuario = StatusUsuario.ATIVO,
) {
  const user = await prismaTest.usuario.create({
    data: {
      authUserId: randomUUID(),
      funcionarioId: employeeId,
      email: createEmail(),
      tipoUsuario: TipoUsuario.REGULAR,
      status,
    },
  });
  trackedUserIds.add(user.id);

  return user;
}

async function createManagedPending(employeeId: string, email = createEmail()) {
  const result = await gerenciarPendenciaService.execute({
    funcionarioId: employeeId,
    email,
    requestId: createRequestId(),
  });
  trackedPendingIds.add(result.cadastroPendenteId);

  return {
    result,
    email,
  };
}

async function consumeRateLimit(input: {
  requestId?: string;
  ip?: string;
  cpf?: string;
}) {
  const requestId = input.requestId ?? createRequestId();
  trackedRequestIds.add(requestId);

  return rateLimitService.execute({
    requestId,
    ip: input.ip ?? createIp(),
    cpf: input.cpf ?? createCpf(),
  });
}

async function cleanupOwnRecords() {
  const pendingIds = [...trackedPendingIds];
  const requestIds = [...trackedRequestIds];
  const userIds = [...trackedUserIds];
  const employeeIds = [...trackedEmployeeIds];

  if (pendingIds.length > 0) {
    await prismaTest.auditoria.deleteMany({
      where: {
        entidade: "CADASTRO_PENDENTE",
        entidadeId: { in: pendingIds },
      },
    });
    await prismaTest.cadastroPendente.deleteMany({
      where: { id: { in: pendingIds } },
    });
  }

  if (requestIds.length > 0) {
    await prismaTest.tentativaCadastroPublico.deleteMany({
      where: { requestId: { in: requestIds } },
    });
  }

  if (userIds.length > 0) {
    await prismaTest.usuario.deleteMany({
      where: { id: { in: userIds } },
    });
  }

  if (employeeIds.length > 0) {
    await prismaTest.vinculoFuncionario.deleteMany({
      where: { funcionarioId: { in: employeeIds } },
    });
    await prismaTest.funcionario.deleteMany({
      where: { id: { in: employeeIds } },
    });
  }

  trackedPendingIds.clear();
  trackedRequestIds.clear();
  trackedUserIds.clear();
  trackedEmployeeIds.clear();
}

afterEach(async () => {
  await cleanupOwnRecords();
});

afterAll(async () => {
  await prismaTest.$disconnect();
});

describe("rate limit do cadastro público", () => {
  it("reutiliza o resultado quando o request_id e os dados são idênticos", async () => {
    const requestId = createRequestId();
    const input = {
      requestId,
      ip: createIp(),
      cpf: createCpf(),
    };

    const first = await consumeRateLimit(input);
    const second = await consumeRateLimit(input);

    expect(first).toMatchObject({
      resultado: ResultadoTentativaCadastroPublico.PERMITIDA,
      reutilizada: false,
    });
    expect(second).toMatchObject({
      resultado: ResultadoTentativaCadastroPublico.PERMITIDA,
      reutilizada: true,
    });
    await expect(
      prismaTest.tentativaCadastroPublico.count({ where: { requestId } }),
    ).resolves.toBe(1);
  });

  it("rejeita o mesmo request_id associado a outros dados", async () => {
    const requestId = createRequestId();

    await consumeRateLimit({
      requestId,
      ip: createIp(),
      cpf: createCpf(),
    });

    await expect(
      consumeRateLimit({
        requestId,
        ip: createIp(2),
        cpf: createCpf(),
      }),
    ).rejects.toMatchObject({
      code: "REQUEST_ID_CONFLITANTE",
    });
  });

  it("permite cinco consultas por IP em quinze minutos e persiste os bloqueios sem contá-los", async () => {
    const ip = createIp();
    const outputs = [];

    for (let index = 0; index < 7; index += 1) {
      outputs.push(
        await consumeRateLimit({
          ip,
          cpf: createCpf(),
        }),
      );
    }

    expect(
      outputs.filter(
        ({ resultado }) =>
          resultado === ResultadoTentativaCadastroPublico.PERMITIDA,
      ),
    ).toHaveLength(5);
    expect(outputs.slice(5).map(({ resultado }) => resultado)).toEqual([
      ResultadoTentativaCadastroPublico.BLOQUEADA_LIMITE_IP,
      ResultadoTentativaCadastroPublico.BLOQUEADA_LIMITE_IP,
    ]);

    const ipHmac = hmac.hashIp(ip).hmac;
    await expect(
      prismaTest.tentativaCadastroPublico.count({
        where: {
          ipHmac,
          resultado: ResultadoTentativaCadastroPublico.PERMITIDA,
        },
      }),
    ).resolves.toBe(5);
  });

  it("permite três consultas por CPF em vinte e quatro horas", async () => {
    const cpf = createCpf();
    const outputs = [];

    for (let index = 0; index < 4; index += 1) {
      outputs.push(
        await consumeRateLimit({
          ip: createIp(index + 1),
          cpf,
        }),
      );
    }

    expect(
      outputs.slice(0, 3).every(({ resultado }) => {
        return resultado === ResultadoTentativaCadastroPublico.PERMITIDA;
      }),
    ).toBe(true);
    expect(outputs[3].resultado).toBe(
      ResultadoTentativaCadastroPublico.BLOQUEADA_LIMITE_CPF,
    );
  });

  it("distingue o bloqueio simultâneo por IP e CPF", async () => {
    const targetIp = createIp();
    const targetCpf = createCpf();

    for (let index = 0; index < 5; index += 1) {
      await consumeRateLimit({
        ip: targetIp,
        cpf: createCpf(),
      });
    }

    for (let index = 0; index < 3; index += 1) {
      await consumeRateLimit({
        ip: createIp(index + 2),
        cpf: targetCpf,
      });
    }

    const blocked = await consumeRateLimit({
      ip: targetIp,
      cpf: targetCpf,
    });

    expect(blocked.resultado).toBe(
      ResultadoTentativaCadastroPublico.BLOQUEADA_LIMITE_IP_E_CPF,
    );
  });

  it("serializa tentativas concorrentes e não ultrapassa o limite por IP", async () => {
    const ip = createIp();
    const outputs = await Promise.all(
      Array.from({ length: 8 }, () =>
        consumeRateLimit({
          ip,
          cpf: createCpf(),
        }),
      ),
    );

    expect(
      outputs.filter(
        ({ resultado }) =>
          resultado === ResultadoTentativaCadastroPublico.PERMITIDA,
      ),
    ).toHaveLength(5);
    expect(
      outputs.filter(
        ({ resultado }) =>
          resultado === ResultadoTentativaCadastroPublico.BLOQUEADA_LIMITE_IP,
      ),
    ).toHaveLength(3);
  }, 60_000);

  it("rejeita IP inválido sem persistir tentativa ou expor o valor", async () => {
    const requestId = createRequestId();
    const invalidIp = "ip-secreto-invalido";

    let capturedError: unknown;
    try {
      await consumeRateLimit({
        requestId,
        ip: invalidIp,
        cpf: createCpf(),
      });
    } catch (error) {
      capturedError = error;
    }

    expect(capturedError).toMatchObject({ code: "ENTRADA_INVALIDA" });
    expect(String(capturedError)).not.toContain(invalidIp);
    await expect(
      prismaTest.tentativaCadastroPublico.count({ where: { requestId } }),
    ).resolves.toBe(0);
  });
});

describe("consulta pública do funcionário", () => {
  it("retorna somente o identificador e o nome mascarado do funcionário elegível", async () => {
    const employee = await createEmployee({
      name: "Danilo Souza Brun",
    });

    const output = await consultarFuncionarioService.execute({
      requestId: createRequestId(),
      ip: createIp(),
      cpf: employee.cpf,
    });

    expect(output).toEqual({
      status: "ELEGIVEL",
      funcionarioId: employee.id,
      nomeMascarado: "Danilo S. B.",
    });
    expect(JSON.stringify(output)).not.toContain(employee.cpf);
  });

  it.each([
    ["inexistente", "INEXISTENTE"],
    ["sem vínculo ativo", "SEM_VINCULO_ATIVO"],
  ] as const)(
    "retorna resposta genérica para funcionário %s",
    async (_, type) => {
      const cpf = createCpf();

      if (type === "SEM_VINCULO_ATIVO") {
        await createEmployee({ cpf, active: false });
      }

      const output = await consultarFuncionarioService.execute({
        requestId: createRequestId(),
        ip: createIp(),
        cpf,
      });

      expect(output).toEqual({ status: "NAO_ELEGIVEL" });
    },
  );

  it.each([StatusUsuario.ATIVO, StatusUsuario.INATIVO])(
    "bloqueia funcionário que já possui usuário local %s",
    async (status) => {
      const employee = await createEmployee();
      await createLocalUser(employee.id, status);

      const output = await consultarFuncionarioService.execute({
        requestId: createRequestId(),
        ip: createIp(),
        cpf: employee.cpf,
      });

      expect(output).toEqual({ status: "NAO_ELEGIVEL" });
    },
  );
});

describe("gestão da pendência", () => {
  it("cria a pendência e a auditoria na mesma transação", async () => {
    const employee = await createEmployee();
    const { result } = await createManagedPending(employee.id);

    const pending = await prismaTest.cadastroPendente.findUniqueOrThrow({
      where: { id: result.cadastroPendenteId },
    });
    const audits = await prismaTest.auditoria.findMany({
      where: {
        entidade: "CADASTRO_PENDENTE",
        entidadeId: pending.id,
      },
    });

    expect(result).toMatchObject({
      versao: 1,
      acao: "CRIAR_USUARIO_AUTH",
    });
    expect(pending.status).toBe(StatusCadastroPendente.PENDENTE);
    expect(pending.expiraEm.getTime() - pending.createdAt.getTime()).toBe(
      24 * 60 * 60 * 1_000,
    );
    expect(audits).toHaveLength(1);
    expect(audits[0]).toMatchObject({
      modulo: "CORE",
      entidade: "CADASTRO_PENDENTE",
      acao: "CRIACAO",
      usuarioId: null,
      versaoEntidade: 1,
    });
  });

  it("renova a mesma pendência com o mesmo e-mail sem gerar nova auditoria", async () => {
    const employee = await createEmployee();
    const { result: created, email } = await createManagedPending(employee.id);

    const renewed = await gerenciarPendenciaService.execute({
      funcionarioId: employee.id,
      email: email.toUpperCase(),
      requestId: createRequestId(),
    });

    const pending = await prismaTest.cadastroPendente.findUniqueOrThrow({
      where: { id: created.cadastroPendenteId },
    });
    expect(renewed).toMatchObject({
      cadastroPendenteId: created.cadastroPendenteId,
      versao: 2,
      acao: "REENVIAR_CONFIRMAR_EMAIL",
    });
    expect(pending).toMatchObject({
      email,
      reenviosNaJanela: 1,
      versao: 2,
    });
    await expect(
      prismaTest.auditoria.count({
        where: { entidadeId: created.cadastroPendenteId },
      }),
    ).resolves.toBe(1);
  });

  it("bloqueia outro e-mail para o mesmo funcionário sem alterar a pendência", async () => {
    const employee = await createEmployee();
    const { result: created } = await createManagedPending(employee.id);

    await expect(
      gerenciarPendenciaService.execute({
        funcionarioId: employee.id,
        email: createEmail(),
        requestId: createRequestId(),
      }),
    ).rejects.toMatchObject({
      code: "PENDENCIA_EMAIL_CONFLITANTE",
    });

    await expect(
      prismaTest.cadastroPendente.findUnique({
        where: { id: created.cadastroPendenteId },
        select: { versao: true, reenviosNaJanela: true },
      }),
    ).resolves.toEqual({
      versao: 1,
      reenviosNaJanela: 0,
    });
  });

  it("permite três reenvios e bloqueia o quarto sem modificar datas ou versão", async () => {
    const employee = await createEmployee();
    const { result: created, email } = await createManagedPending(employee.id);

    for (let index = 0; index < 3; index += 1) {
      await gerenciarPendenciaService.execute({
        funcionarioId: employee.id,
        email,
        requestId: createRequestId(),
      });
    }

    const beforeBlock = await prismaTest.cadastroPendente.findUniqueOrThrow({
      where: { id: created.cadastroPendenteId },
    });

    await expect(
      gerenciarPendenciaService.execute({
        funcionarioId: employee.id,
        email,
        requestId: createRequestId(),
      }),
    ).rejects.toMatchObject({ code: "LIMITE_REENVIOS_ATINGIDO" });

    const afterBlock = await prismaTest.cadastroPendente.findUniqueOrThrow({
      where: { id: created.cadastroPendenteId },
    });
    expect(afterBlock).toEqual(beforeBlock);
  });

  it("reinicia a contagem depois de vinte e quatro horas", async () => {
    const employee = await createEmployee();
    const { result: created, email } = await createManagedPending(employee.id);
    const oldWindow = new Date(Date.now() - 25 * 60 * 60 * 1_000);

    await prismaTest.cadastroPendente.update({
      where: { id: created.cadastroPendenteId },
      data: {
        reenviosNaJanela: 3,
        janelaReenviosIniciadaEm: oldWindow,
        ultimoReenvioEm: oldWindow,
      },
    });

    await gerenciarPendenciaService.execute({
      funcionarioId: employee.id,
      email,
      requestId: createRequestId(),
    });

    const renewed = await prismaTest.cadastroPendente.findUniqueOrThrow({
      where: { id: created.cadastroPendenteId },
    });
    expect(renewed.reenviosNaJanela).toBe(1);
    expect(renewed.janelaReenviosIniciadaEm?.getTime()).toBeGreaterThan(
      oldWindow.getTime(),
    );
  });

  it("expira sob demanda e preserva o registro histórico antes de criar outro", async () => {
    const employee = await createEmployee();
    const { result: original, email } = await createManagedPending(employee.id);
    const createdAt = new Date(Date.now() - 26 * 60 * 60 * 1_000);
    const expiredAt = new Date(Date.now() - 60 * 60 * 1_000);

    await prismaTest.cadastroPendente.update({
      where: { id: original.cadastroPendenteId },
      data: {
        createdAt,
        updatedAt: createdAt,
        expiraEm: expiredAt,
      },
    });

    const replacement = await gerenciarPendenciaService.execute({
      funcionarioId: employee.id,
      email,
      requestId: createRequestId(),
    });
    trackedPendingIds.add(replacement.cadastroPendenteId);

    const records = await prismaTest.cadastroPendente.findMany({
      where: { funcionarioId: employee.id },
      orderBy: { createdAt: "asc" },
    });
    expect(records).toHaveLength(2);
    expect(records[0].status).toBe(StatusCadastroPendente.EXPIRADO);
    expect(records[0].expiradoEm).not.toBeNull();
    expect(records[1].status).toBe(StatusCadastroPendente.PENDENTE);
  });

  it.each([StatusUsuario.ATIVO, StatusUsuario.INATIVO])(
    "bloqueia a criação quando já existe usuário local %s",
    async (status) => {
      const employee = await createEmployee();
      await createLocalUser(employee.id, status);

      await expect(
        gerenciarPendenciaService.execute({
          funcionarioId: employee.id,
          email: createEmail(),
          requestId: createRequestId(),
        }),
      ).rejects.toMatchObject({ code: "FUNCIONARIO_NAO_ELEGIVEL" });
    },
  );
});

describe("transições e concorrência da pendência", () => {
  it("vincula auth_user_id e confirma a pendência com auditoria", async () => {
    const employee = await createEmployee();
    const { result: created } = await createManagedPending(employee.id);

    const bound = await transicionarCadastroService.vincularAuthUser({
      cadastroPendenteId: created.cadastroPendenteId,
      authUserId: randomUUID(),
      versao: created.versao,
    });
    const confirmed = await transicionarCadastroService.confirmar({
      cadastroPendenteId: bound.id,
      requestId: createRequestId(),
      versao: bound.versao,
    });

    expect(confirmed.status).toBe(StatusCadastroPendente.CONFIRMADO);
    expect(confirmed.confirmadoEm).not.toBeNull();
    await expect(
      prismaTest.auditoria.count({
        where: { entidadeId: created.cadastroPendenteId },
      }),
    ).resolves.toBe(2);
  });

  it("aceita as transições PENDENTE para EXPIRADO e FALHA", async () => {
    const firstEmployee = await createEmployee();
    const secondEmployee = await createEmployee();
    const { result: expiring } = await createManagedPending(firstEmployee.id);
    const { result: failing } = await createManagedPending(secondEmployee.id);

    const expired = await transicionarCadastroService.expirar({
      cadastroPendenteId: expiring.cadastroPendenteId,
      requestId: createRequestId(),
      versao: expiring.versao,
    });
    const failed = await transicionarCadastroService.falhar({
      cadastroPendenteId: failing.cadastroPendenteId,
      requestId: createRequestId(),
      versao: failing.versao,
      codigoFalha: CodigoFalhaCadastroPendente.COMPENSACAO_AUTH_FALHOU,
    });

    expect(expired).toMatchObject({
      status: StatusCadastroPendente.EXPIRADO,
      versao: 2,
    });
    expect(expired.expiradoEm).not.toBeNull();
    expect(failed).toMatchObject({
      status: StatusCadastroPendente.FALHA,
      codigoFalha: CodigoFalhaCadastroPendente.COMPENSACAO_AUTH_FALHOU,
      versao: 2,
    });
    expect(failed.falhaEm).not.toBeNull();
  });

  it("rejeita confirmação sem auth_user_id, falha sem código e transição terminal", async () => {
    const employee = await createEmployee();
    const { result: created } = await createManagedPending(employee.id);

    await expect(
      transicionarCadastroService.confirmar({
        cadastroPendenteId: created.cadastroPendenteId,
        requestId: createRequestId(),
        versao: created.versao,
      }),
    ).rejects.toMatchObject({ code: "TRANSICAO_INVALIDA" });

    await expect(
      transicionarCadastroService.falhar({
        cadastroPendenteId: created.cadastroPendenteId,
        requestId: createRequestId(),
        versao: created.versao,
        codigoFalha: undefined as never,
      }),
    ).rejects.toMatchObject({ code: "TRANSICAO_INVALIDA" });

    const expired = await transicionarCadastroService.expirar({
      cadastroPendenteId: created.cadastroPendenteId,
      requestId: createRequestId(),
      versao: created.versao,
    });

    await expect(
      transicionarCadastroService.expirar({
        cadastroPendenteId: created.cadastroPendenteId,
        requestId: createRequestId(),
        versao: expired.versao,
      }),
    ).rejects.toMatchObject({ code: "TRANSICAO_INVALIDA" });
  });

  it("usa a versão para impedir duas vinculações concorrentes", async () => {
    const employee = await createEmployee();
    const { result: created } = await createManagedPending(employee.id);

    const outcomes = await Promise.allSettled([
      transicionarCadastroService.vincularAuthUser({
        cadastroPendenteId: created.cadastroPendenteId,
        authUserId: randomUUID(),
        versao: created.versao,
      }),
      transicionarCadastroService.vincularAuthUser({
        cadastroPendenteId: created.cadastroPendenteId,
        authUserId: randomUUID(),
        versao: created.versao,
      }),
    ]);

    expect(
      outcomes.filter(({ status }) => status === "fulfilled"),
    ).toHaveLength(1);
    const rejected = outcomes.find(({ status }) => status === "rejected");
    expect(rejected).toMatchObject({
      status: "rejected",
      reason: expect.objectContaining({ code: "VERSAO_CONFLITANTE" }),
    });
  });
});

describe("auditoria e limites de persistência", () => {
  it("não audita consultas, rate limit ou reenvios", async () => {
    const employee = await createEmployee();
    const { result: created, email } = await createManagedPending(employee.id);

    await consultarFuncionarioService.execute({
      requestId: createRequestId(),
      ip: createIp(),
      cpf: employee.cpf,
    });
    await gerenciarPendenciaService.execute({
      funcionarioId: employee.id,
      email,
      requestId: createRequestId(),
    });

    await expect(
      prismaTest.auditoria.count({
        where: { entidadeId: created.cadastroPendenteId },
      }),
    ).resolves.toBe(1);
  });

  it("não inclui CPF, IP, HMAC, senha, token ou e-mail completo nas auditorias", async () => {
    const employee = await createEmployee();
    const ip = createIp();
    const email = createEmail();
    await consumirConsulta(employee.cpf, ip);
    const { result: created } = await createManagedPending(employee.id, email);

    await transicionarCadastroService.expirar({
      cadastroPendenteId: created.cadastroPendenteId,
      requestId: createRequestId(),
      versao: created.versao,
    });

    const audits = await prismaTest.auditoria.findMany({
      where: { entidadeId: created.cadastroPendenteId },
    });
    const serialized = JSON.stringify(audits);

    expect(serialized).not.toContain(employee.cpf);
    expect(serialized).not.toContain(ip);
    expect(serialized).not.toContain(email);
    expect(serialized).not.toContain(hmac.hashCpf(employee.cpf).hmac);
    expect(serialized).not.toContain(hmac.hashIp(ip).hmac);
    expect(serialized.toLowerCase()).not.toContain("senha");
    expect(serialized.toLowerCase()).not.toContain("token");
  });

  it("não cria usuário local nem conta Admin", async () => {
    const employee = await createEmployee();
    await consumirConsulta(employee.cpf, createIp());
    await createManagedPending(employee.id);

    await expect(prismaTest.usuario.count()).resolves.toBe(initialUsers);
    await expect(
      prismaTest.usuario.count({
        where: { tipoUsuario: TipoUsuario.ADMIN },
      }),
    ).resolves.toBe(initialAdmins);
  });
});

async function consumirConsulta(cpf: string, ip: string) {
  return consultarFuncionarioService.execute({
    requestId: createRequestId(),
    ip,
    cpf,
  });
}
