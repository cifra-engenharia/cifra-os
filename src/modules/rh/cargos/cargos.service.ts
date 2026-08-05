import type { CategoriaCargo } from "@/generated/prisma/client";

import { CargoError } from "./cargos.errors";
import type {
  CargoListResult,
  CargoRecord,
  CargoRepository,
} from "./cargos.repository";
import {
  CARGO_PAGE_SIZE,
  cargoListSchema,
  changeCargoStatusSchema,
  createCargoSchema,
  normalizeCargoNameKey,
  updateCargoSchema,
  type CargoListInput,
} from "./cargos.schemas";

type WriteContext = {
  usuarioId: string;
  requestId: string;
};

export class CargoService {
  constructor(private readonly repository: CargoRepository) {}

  async list(input: unknown): Promise<
    CargoListResult & {
      pagina: number;
      pageSize: number;
      totalPages: number;
      filters: CargoListInput;
    }
  > {
    const filters = cargoListSchema.parse(input);
    const result = await this.repository.list({
      ...filters,
      pageSize: CARGO_PAGE_SIZE,
    });
    const totalPages = Math.max(1, Math.ceil(result.total / CARGO_PAGE_SIZE));

    if (filters.pagina > totalPages && result.total > 0) {
      return this.list({ ...filters, pagina: totalPages });
    }

    return {
      ...result,
      pagina: filters.pagina,
      pageSize: CARGO_PAGE_SIZE,
      totalPages,
      filters,
    };
  }

  async create(input: unknown, context: WriteContext): Promise<CargoRecord> {
    const data = createCargoSchema.parse(input);
    const normalizedName = normalizeCargoNameKey(data.nome);

    return this.repository.withTransaction(async (transaction) => {
      await transaction.acquireLocks([`cargo:nome:${normalizedName}`]);
      if (await transaction.findByNormalizedName(normalizedName)) {
        throw new CargoError("CARGO_NOME_DUPLICADO");
      }

      const cargo = await transaction.create(data);
      await transaction.createAudit({
        cargoId: cargo.id,
        action: "CRIACAO",
        usuarioId: context.usuarioId,
        requestId: context.requestId,
        version: cargo.versao,
        next: cargoAuditData(cargo),
        changedFields: ["nome", "categoria", "ativo"],
      });
      return cargo;
    });
  }

  async update(input: unknown, context: WriteContext): Promise<CargoRecord> {
    const data = updateCargoSchema.parse(input);
    const normalizedName = normalizeCargoNameKey(data.nome);

    return this.repository.withTransaction(async (transaction) => {
      await transaction.acquireLocks([
        `cargo:id:${data.id}`,
        `cargo:nome:${normalizedName}`,
      ]);
      const current = await transaction.findById(data.id);
      if (!current) throw new CargoError("CARGO_NAO_ENCONTRADO");
      if (await transaction.findByNormalizedName(normalizedName, current.id)) {
        throw new CargoError("CARGO_NOME_DUPLICADO");
      }

      const changedFields = [
        ...(current.nome !== data.nome ? ["nome"] : []),
        ...(current.categoria !== data.categoria ? ["categoria"] : []),
      ];
      if (changedFields.length === 0) return current;

      const updated = await transaction.update(data);
      if (!updated) throw new CargoError("CARGO_CONFLITO_VERSAO");
      await transaction.createAudit({
        cargoId: updated.id,
        action: "ATUALIZACAO",
        usuarioId: context.usuarioId,
        requestId: context.requestId,
        version: updated.versao,
        previous: cargoAuditData(current),
        next: cargoAuditData(updated),
        changedFields,
      });
      return updated;
    });
  }

  async inactivate(
    input: unknown,
    context: WriteContext,
  ): Promise<CargoRecord> {
    return this.changeStatus(input, false, "INATIVACAO", context);
  }

  async reactivate(
    input: unknown,
    context: WriteContext,
  ): Promise<CargoRecord> {
    return this.changeStatus(input, true, "REATIVACAO", context);
  }

  async requireActiveForAssignment(id: string): Promise<CargoRecord> {
    const cargo = await this.repository.findById(id);
    if (!cargo) throw new CargoError("CARGO_NAO_ENCONTRADO");
    if (!cargo.ativo) throw new CargoError("CARGO_INATIVO");
    return cargo;
  }

  private async changeStatus(
    input: unknown,
    active: boolean,
    action: "INATIVACAO" | "REATIVACAO",
    context: WriteContext,
  ): Promise<CargoRecord> {
    const data = changeCargoStatusSchema.parse(input);
    return this.repository.withTransaction(async (transaction) => {
      await transaction.acquireLocks([`cargo:id:${data.id}`]);
      const current = await transaction.findById(data.id);
      if (!current) throw new CargoError("CARGO_NAO_ENCONTRADO");
      if (current.ativo === active) return current;

      const updated = await transaction.update({ ...data, ativo: active });
      if (!updated) throw new CargoError("CARGO_CONFLITO_VERSAO");
      await transaction.createAudit({
        cargoId: updated.id,
        action,
        usuarioId: context.usuarioId,
        requestId: context.requestId,
        version: updated.versao,
        previous: cargoAuditData(current),
        next: cargoAuditData(updated),
        changedFields: ["ativo"],
      });
      return updated;
    });
  }
}

function cargoAuditData(cargo: {
  nome: string;
  categoria: CategoriaCargo;
  ativo: boolean;
  versao: number;
}) {
  return {
    nome: cargo.nome,
    categoria: cargo.categoria,
    ativo: cargo.ativo,
    versao: cargo.versao,
  };
}
