import "server-only";
import { createHash } from "node:crypto";
import { z } from "zod";
import type {
  PerfilRepository,
  PerfilTransaction,
  PerfilRecord,
  UsuarioImpacto,
} from "./perfis.repository";
import { normalizeNome, statusComPerfil } from "./perfis.rules";
import {
  cadastroSchema,
  editarSchema,
  listSchema,
  previaSchema,
  statusSchema,
} from "./perfis.schemas";

export class PerfilError extends Error {
  constructor(
    public readonly code:
      "NAO_ENCONTRADO" | "DUPLICADO" | "CONFLITO" | "IMPACTO_ALTERADO",
    public readonly existente?: {
      id: string;
      nome: string;
      ativo: boolean;
      versao: number;
    },
  ) {
    super(code);
  }
}
export class PerfilService {
  constructor(
    private readonly repository: PerfilRepository,
    private readonly authorize: (
      permission: string,
    ) => Promise<{ usuarioId: string }>,
  ) {}
  async list(raw: unknown) {
    await this.authorize("admin.perfis.visualizar");
    const filters = listSchema.parse(raw);
    let result = await this.repository.list(filters);
    const totalPages = Math.max(1, Math.ceil(result.total / 20));
    if (filters.pagina > totalPages) {
      filters.pagina = totalPages;
      result = await this.repository.list(filters);
    }
    return { ...result, pagina: filters.pagina, totalPages };
  }
  async create(raw: unknown, requestId: string) {
    const actor = await this.authorize("admin.perfis.gerenciar");
    const data = cadastroSchema.parse(raw);
    return this.repository.withTransaction(async (tx) => {
      await this.unique(tx, data.nome);
      const saved = await tx.create(data);
      await tx.audit({
        entity: "PERFIL",
        entityId: saved.id,
        action: "CRIACAO",
        actorId: actor.usuarioId,
        requestId,
        version: saved.versao,
        after: { ...data, ativo: saved.ativo },
        changedFields: ["nome", "descricao", "ativo"],
      });
      return saved;
    });
  }
  async update(id: string, raw: unknown, requestId: string) {
    const actor = await this.authorize("admin.perfis.gerenciar");
    z.uuid().parse(id);
    const { versao, ...data } = editarSchema.parse(raw);
    return this.repository.withTransaction(async (tx) => {
      const before = await this.require(tx, id);
      if (before.versao !== versao) throw new PerfilError("CONFLITO");
      await this.unique(tx, data.nome, id);
      const saved = await tx.update(id, versao, data);
      if (!saved) throw new PerfilError("CONFLITO");
      await tx.audit({
        entity: "PERFIL",
        entityId: id,
        action: "ATUALIZACAO",
        actorId: actor.usuarioId,
        requestId,
        version: saved.versao,
        before: { nome: before.nome, descricao: before.descricao },
        after: { nome: saved.nome, descricao: saved.descricao },
        changedFields: ["nome", "descricao"],
      });
      return saved;
    });
  }
  async preview(id: string, raw: unknown) {
    await this.authorize("admin.perfis.alterar_status");
    z.uuid().parse(id);
    const { ativo } = previaSchema.parse(raw);
    return this.repository.withTransaction(async (tx) =>
      this.impact(await this.require(tx, id), await tx.users(id), ativo),
    );
  }
  async changeStatus(id: string, raw: unknown, requestId: string) {
    const actor = await this.authorize("admin.perfis.alterar_status");
    z.uuid().parse(id);
    const data = statusSchema.parse(raw);
    return this.repository.withTransaction(async (tx) => {
      const before = await this.require(tx, id);
      if (before.versao !== data.versao || before.ativo === data.ativo)
        throw new PerfilError("CONFLITO");
      const users = await tx.users(id);
      const impact = this.impact(before, users, data.ativo);
      if (impact.impacto !== data.impacto)
        throw new PerfilError("IMPACTO_ALTERADO");
      const saved = await tx.update(id, data.versao, { ativo: data.ativo });
      if (!saved) throw new PerfilError("CONFLITO");
      for (const user of users) {
        const next = impact.usuarios.find((item) => item.id === user.id)!;
        if (next.statusDepois === user.status) continue;
        if (!(await tx.updateUser(user.id, user.versao, next.statusDepois)))
          throw new PerfilError("CONFLITO");
        await tx.audit({
          entity: "USUARIO",
          entityId: user.id,
          action: "ALTERACAO_STATUS",
          actorId: actor.usuarioId,
          requestId,
          version: user.versao + 1,
          before: { status: user.status },
          after: { status: next.statusDepois },
          changedFields: ["status"],
        });
      }
      await tx.audit({
        entity: "PERFIL",
        entityId: id,
        action: data.ativo ? "REATIVACAO" : "INATIVACAO",
        actorId: actor.usuarioId,
        requestId,
        version: saved.versao,
        before: { ativo: before.ativo },
        after: { ativo: saved.ativo },
        changedFields: ["ativo"],
      });
      return saved;
    });
  }
  private impact(
    perfil: PerfilRecord,
    users: UsuarioImpacto[],
    ativo: boolean,
  ) {
    const usuarios = users.map((user) => {
      const temOutroPerfilAtivo = user.perfis.some(
        (item) => item.perfilId !== perfil.id && item.perfil.ativo,
      );
      return {
        id: user.id,
        email: user.email,
        tipoUsuario: user.tipoUsuario,
        statusAntes: user.status,
        statusDepois: statusComPerfil(
          user.tipoUsuario,
          user.status,
          ativo || temOutroPerfilAtivo,
        ),
        temOutroPerfilAtivo,
      };
    });
    const impacto = createHash("sha256")
      .update(
        JSON.stringify({
          id: perfil.id,
          versao: perfil.versao,
          ativo,
          usuarios,
          versions: users.map((user) => user.versao),
        }),
      )
      .digest("hex");
    return {
      perfil: { id: perfil.id, nome: perfil.nome, versao: perfil.versao },
      ativo,
      usuarios,
      impacto,
    };
  }
  private async require(tx: PerfilTransaction, id: string) {
    const perfil = await tx.find(id);
    if (!perfil) throw new PerfilError("NAO_ENCONTRADO");
    return perfil;
  }
  private async unique(tx: PerfilTransaction, nome: string, id?: string) {
    const existing = (await tx.names()).find(
      (item) =>
        item.id !== id && normalizeNome(item.nome) === normalizeNome(nome),
    );
    if (existing)
      throw new PerfilError("DUPLICADO", {
        id: existing.id,
        nome: existing.nome,
        ativo: existing.ativo,
        versao: existing.versao,
      });
  }
}
