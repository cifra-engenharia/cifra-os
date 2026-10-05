import "server-only";
import { createHash } from "node:crypto";
import { z } from "zod";
import { statusComPerfil } from "../perfis/perfis.rules";
import type {
  UsuarioPerfisRepository,
  UsuarioPerfisTransaction,
} from "./usuario-perfis.repository";

const selection = z
  .object({
    versao: z.number().int().positive(),
    perfilIds: z
      .array(z.uuid())
      .max(500)
      .transform((ids) => [...new Set(ids)].sort()),
  })
  .strict();
const confirmedSelection = selection.extend({
  confirmado: z.literal(true),
  impacto: z.string().regex(/^[a-f0-9]{64}$/),
});

export class UsuarioPerfisError extends Error {
  constructor(
    public readonly code:
      | "NAO_ENCONTRADO"
      | "PERFIL_INVALIDO"
      | "CONFLITO"
      | "IMPACTO_ALTERADO"
      | "USUARIO_INATIVO",
  ) {
    super(code);
  }
}
export class UsuarioPerfisService {
  constructor(
    private readonly repository: UsuarioPerfisRepository,
    private readonly authorize: (
      permission: string,
    ) => Promise<{ usuarioId: string }>,
  ) {}

  async read(id: string) {
    await this.authorize("admin.usuarios.gerenciar_perfis");
    z.uuid().parse(id);
    return this.repository.withTransaction(async (tx) => ({
      usuario: await this.require(tx, id),
      catalogo: await tx.profiles(),
    }));
  }
  async preview(id: string, raw: unknown) {
    await this.authorize("admin.usuarios.gerenciar_perfis");
    z.uuid().parse(id);
    const data = selection.parse(raw);
    return this.repository.withTransaction(
      async (tx) => (await this.impact(tx, id, data)).preview,
    );
  }
  async save(id: string, raw: unknown, requestId: string) {
    const actor = await this.authorize("admin.usuarios.gerenciar_perfis");
    z.uuid().parse(id);
    const data = confirmedSelection.parse(raw);
    return this.repository.withTransaction(async (tx) => {
      const { user, added, removed, preview } = await this.impact(tx, id, data);
      if (data.impacto !== preview.impacto)
        throw new UsuarioPerfisError("IMPACTO_ALTERADO");
      if (!added.length && !removed.length)
        return { id, versao: user.versao, status: user.status };
      if (!(await tx.update(id, user.versao, preview.statusDepois)))
        throw new UsuarioPerfisError("CONFLITO");
      await tx.change(id, added, removed);
      const auditContext = {
        entity: "USUARIO" as const,
        entityId: id,
        actorId: actor.usuarioId,
        requestId,
        version: user.versao + 1,
      };
      if (added.length)
        await tx.audit({
          ...auditContext,
          action: "ATRIBUICAO_PERFIL",
          after: { perfilIds: added },
          changedFields: ["perfilIds"],
        });
      if (removed.length)
        await tx.audit({
          ...auditContext,
          action: "REMOCAO_PERFIL",
          before: { perfilIds: removed },
          changedFields: ["perfilIds"],
        });
      if (preview.statusDepois !== user.status)
        await tx.audit({
          ...auditContext,
          action: "ALTERACAO_STATUS",
          before: { status: user.status },
          after: { status: preview.statusDepois },
          changedFields: ["status"],
        });
      return { id, versao: user.versao + 1, status: preview.statusDepois };
    });
  }
  private async require(tx: UsuarioPerfisTransaction, id: string) {
    const user = await tx.user(id);
    if (!user) throw new UsuarioPerfisError("NAO_ENCONTRADO");
    return user;
  }
  private async impact(
    tx: UsuarioPerfisTransaction,
    id: string,
    data: { versao: number; perfilIds: string[] },
  ) {
    const user = await this.require(tx, id);
    if (user.versao !== data.versao) throw new UsuarioPerfisError("CONFLITO");
    const profiles = await tx.profiles();
    if (data.perfilIds.some((id) => !profiles.some((p) => p.id === id)))
      throw new UsuarioPerfisError("PERFIL_INVALIDO");
    const added = data.perfilIds.filter((id) => !user.perfilIds.includes(id));
    const removed = user.perfilIds
      .filter((id) => !data.perfilIds.includes(id))
      .sort();
    if (user.status === "INATIVO" && added.length)
      throw new UsuarioPerfisError("USUARIO_INATIVO");
    const next = profiles.filter((p) => data.perfilIds.includes(p.id));
    const statusDepois = statusComPerfil(
      user.tipoUsuario,
      user.status,
      next.some((p) => p.ativo),
    );
    const permissions = (ids: string[], status: string) =>
      user.tipoUsuario === "ADMIN" || status !== "ATIVO"
        ? []
        : [
            ...new Set(
              profiles
                .filter((p) => p.ativo && ids.includes(p.id))
                .flatMap((p) => p.permissoes),
            ),
          ].sort();
    const before = permissions(user.perfilIds, user.status);
    const after = permissions(data.perfilIds, statusDepois);
    const relevant = profiles.filter(
      (p) => user.perfilIds.includes(p.id) || data.perfilIds.includes(p.id),
    );
    const impacto = createHash("sha256")
      .update(
        JSON.stringify({ user, selected: data.perfilIds, profiles: relevant }),
      )
      .digest("hex");
    return {
      user,
      added,
      removed,
      preview: {
        usuario: user,
        perfilIds: data.perfilIds,
        statusDepois,
        impacto,
        adicionados: profiles
          .filter((p) => added.includes(p.id))
          .map((p) => p.nome),
        removidos: profiles
          .filter((p) => removed.includes(p.id))
          .map((p) => p.nome),
        concedidas: after.filter((code) => !before.includes(code)),
        perdidas: before.filter((code) => !after.includes(code)),
        permissoesDepois: after,
      },
    };
  }
}
