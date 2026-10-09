import { ClienteError } from "./clientes.errors";
import type {
  ClienteListResult,
  ClienteRecord,
  ClienteRepository,
} from "./clientes.repository";
import {
  CLIENTE_PAGE_SIZE,
  changeClienteStatusSchema,
  clienteListSchema,
  createClienteSchema,
  normalizeClienteNameKey,
  updateClienteSchema,
  type ClienteListInput,
} from "./clientes.schemas";

type WriteContext = {
  usuarioId: string;
  requestId: string;
};

export class ClienteService {
  constructor(private readonly repository: ClienteRepository) {}

  async list(input: unknown): Promise<
    ClienteListResult & {
      pagina: number;
      pageSize: number;
      totalPages: number;
      filters: ClienteListInput;
    }
  > {
    const filters = clienteListSchema.parse(input);
    const result = await this.repository.list({
      ...filters,
      pageSize: CLIENTE_PAGE_SIZE,
    });
    const totalPages = Math.max(1, Math.ceil(result.total / CLIENTE_PAGE_SIZE));

    if (filters.pagina > totalPages && result.total > 0) {
      return this.list({ ...filters, pagina: totalPages });
    }

    return {
      ...result,
      pagina: filters.pagina,
      pageSize: CLIENTE_PAGE_SIZE,
      totalPages,
      filters,
    };
  }

  async create(input: unknown, context: WriteContext): Promise<ClienteRecord> {
    const data = createClienteSchema.parse(input);
    const nomeNormalizado = normalizeClienteNameKey(data.nome);

    return this.repository.withTransaction(async (transaction) => {
      await transaction.acquireLocks([
        `cliente:nome:${nomeNormalizado}`,
        `cliente:cnpj:${data.cnpj}`,
      ]);
      const existing = await transaction.findByNormalizedName(nomeNormalizado);
      if (existing) {
        throw new ClienteError(
          existing.ativo
            ? "CLIENTE_NOME_DUPLICADO"
            : "CLIENTE_INATIVO_EXISTENTE",
        );
      }

      if (await transaction.findByCnpj(data.cnpj))
        throw new ClienteError("CLIENTE_CNPJ_DUPLICADO");
      const cliente = await transaction.create({
        cnpj: data.cnpj,
        nome: data.nome,
        nomeNormalizado,
      });
      await transaction.createAudit({
        clienteId: cliente.id,
        action: "CRIACAO",
        usuarioId: context.usuarioId,
        requestId: context.requestId,
        version: cliente.versao,
        next: clienteAuditData(cliente),
        changedFields: ["nome", "cnpj", "ativo"],
      });
      return cliente;
    });
  }

  async update(input: unknown, context: WriteContext): Promise<ClienteRecord> {
    const data = updateClienteSchema.parse(input);
    const nomeNormalizado = normalizeClienteNameKey(data.nome);

    return this.repository.withTransaction(async (transaction) => {
      await transaction.acquireLocks([
        `cliente:id:${data.id}`,
        `cliente:nome:${nomeNormalizado}`,
        ...(data.cnpj ? [`cliente:cnpj:${data.cnpj}`] : []),
      ]);
      const current = await transaction.findById(data.id);
      if (!current) throw new ClienteError("CLIENTE_NAO_ENCONTRADO");
      if (!current.ativo) throw new ClienteError("CLIENTE_INATIVO");
      if (await transaction.findByNormalizedName(nomeNormalizado, current.id)) {
        throw new ClienteError("CLIENTE_NOME_DUPLICADO");
      }
      const cnpj = data.cnpj === undefined ? current.cnpj : data.cnpj;
      if (
        cnpj &&
        cnpj !== current.cnpj &&
        (await transaction.findByCnpj(cnpj, current.id))
      )
        throw new ClienteError("CLIENTE_CNPJ_DUPLICADO");
      const changedFields = [
        ...(current.nome !== data.nome ? ["nome"] : []),
        ...(current.cnpj !== cnpj ? ["cnpj"] : []),
      ];
      if (changedFields.length === 0) return current;

      const updated = await transaction.update({
        cnpj,
        id: data.id,
        nome: data.nome,
        nomeNormalizado,
        versao: data.versao,
      });
      if (!updated) throw new ClienteError("CLIENTE_CONFLITO_VERSAO");
      await transaction.createAudit({
        clienteId: updated.id,
        action: "ATUALIZACAO",
        usuarioId: context.usuarioId,
        requestId: context.requestId,
        version: updated.versao,
        previous: clienteAuditData(current),
        next: clienteAuditData(updated),
        changedFields,
      });
      return updated;
    });
  }

  async inactivate(
    input: unknown,
    context: WriteContext,
  ): Promise<ClienteRecord> {
    return this.changeStatus(input, false, "INATIVACAO", context);
  }

  async reactivate(
    input: unknown,
    context: WriteContext,
  ): Promise<ClienteRecord> {
    return this.changeStatus(input, true, "REATIVACAO", context);
  }

  async requireActiveForAssignment(id: string): Promise<ClienteRecord> {
    const cliente = await this.repository.findById(id);
    if (!cliente) throw new ClienteError("CLIENTE_NAO_ENCONTRADO");
    if (!cliente.ativo) throw new ClienteError("CLIENTE_INATIVO");
    return cliente;
  }

  private async changeStatus(
    input: unknown,
    active: boolean,
    action: "INATIVACAO" | "REATIVACAO",
    context: WriteContext,
  ): Promise<ClienteRecord> {
    const data = changeClienteStatusSchema.parse(input);
    return this.repository.withTransaction(async (transaction) => {
      await transaction.acquireLocks([`cliente:id:${data.id}`]);
      const current = await transaction.findById(data.id);
      if (!current) throw new ClienteError("CLIENTE_NAO_ENCONTRADO");
      if (current.ativo === active) return current;

      const updated = await transaction.update({ ...data, ativo: active });
      if (!updated) throw new ClienteError("CLIENTE_CONFLITO_VERSAO");
      await transaction.createAudit({
        clienteId: updated.id,
        action,
        usuarioId: context.usuarioId,
        requestId: context.requestId,
        version: updated.versao,
        previous: clienteAuditData(current),
        next: clienteAuditData(updated),
        changedFields: ["ativo"],
      });
      return updated;
    });
  }
}

function clienteAuditData(cliente: {
  cnpj: string | null;
  nome: string;
  ativo: boolean;
  versao: number;
}) {
  return {
    cnpj: cliente.cnpj,
    nome: cliente.nome,
    ativo: cliente.ativo,
    versao: cliente.versao,
  };
}
