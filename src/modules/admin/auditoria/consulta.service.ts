import "server-only";
import { z } from "zod";
import {
  adminAuditReadSummary,
  sanitizeAdminAuditRead,
} from "@/core/audit/admin-audit";
import { auditoriaFiltersSchema } from "./consulta.schemas";
import { AuditoriaRetencaoService } from "./retencao.service";
import type {
  AuditQueryRepository,
  AuditRecord,
  AuditSnapshot,
} from "./consulta.repository";
import { auditCsv } from "./consulta.csv";

export const AUDITORIA_PERMISSION = "admin.auditoria.gerenciar";
export class AuditExportLimitError extends Error {
  constructor() {
    super("A exportação permite até 10 mil eventos. Restrinja os filtros.");
  }
}
function present(
  record: AuditRecord,
  retention: AuditoriaRetencaoService,
  now: Date,
) {
  const before = sanitizeAdminAuditRead(
    record.entidade,
    record.dadosAnteriores,
  );
  const after = sanitizeAdminAuditRead(record.entidade, record.dadosNovos);
  const allowed = new Set([
    ...Object.keys(typeof before === "object" && before ? before : {}),
    ...Object.keys(typeof after === "object" && after ? after : {}),
  ]);
  const retencao = retention.classify(record, now).retencao!;
  return {
    id: record.id,
    modulo: "ADMIN" as const,
    entidade: record.entidade,
    entidadeId: record.entidadeId,
    acao: record.acao,
    createdAt: record.createdAt.toISOString(),
    usuarioId: record.usuarioId,
    ...(record.usuarioIncorporadoEmail ? { incorporado: record.usuarioIncorporadoEmail } : {}),
    executor:
      record.usuario?.funcionario?.nome ??
      record.usuario?.email ??
      "Sem executor identificado",
    requestId: record.requestId,
    versaoEntidade: record.versaoEntidade,
    resumo: adminAuditReadSummary(record.entidade, record.acao, record.resumo),
    criticidade: record.criticidade,
    dadosAnteriores: before,
    dadosNovos: after,
    camposAlterados:
      record.entidade === "SECRET"
        ? ["valor"]
        : Array.isArray(record.camposAlterados)
          ? record.camposAlterados.filter(
              (v): v is string => typeof v === "string" && allowed.has(v),
            )
          : [],
    retencao: {
      ...retencao,
      expiraEm: retencao.expiraEm?.toISOString() ?? null,
    },
  };
}
export type AuditoriaItem = ReturnType<typeof present>;
export type AuditoriaList = Awaited<ReturnType<AuditQueryService["list"]>>;
export class AuditQueryService {
  constructor(
    private readonly repository: AuditQueryRepository,
    private readonly authorize: (permission: string) => Promise<unknown>,
    private readonly clock = () => new Date(),
  ) {}
  private project(result: AuditSnapshot) {
    const retention = new AuditoriaRetencaoService(result.history);
    const now = this.clock();
    return result.items
      .filter((e) => e.modulo === "ADMIN")
      .map((e) => present(e, retention, now));
  }
  async list(input: unknown) {
    await this.authorize(AUDITORIA_PERMISSION);
    const filters = auditoriaFiltersSchema.parse(input);
    const result = await this.repository.read(filters, "list");
    const items = this.project(result).map((item) => ({
      id: item.id,
      modulo: item.modulo,
      createdAt: item.createdAt,
      executor: item.executor,
      ...(item.incorporado ? { incorporado: item.incorporado } : {}),
      acao: item.acao,
      entidade: item.entidade,
      resumo: item.resumo,
      criticidade: item.criticidade,
      retencao: item.retencao,
    }));
    return {
      items,
      total: result.total,
      references: result.references,
      filters: { ...filters, pagina: result.pagina },
      pagina: result.pagina,
      totalPages: Math.max(1, Math.ceil(result.total / 20)),
    };
  }
  async detail(id: string) {
    await this.authorize(AUDITORIA_PERMISSION);
    const result = await this.repository.read(
      auditoriaFiltersSchema.parse({}),
      "detail",
      z.uuid().parse(id),
    );
    return this.project(result)[0] ?? null;
  }
  async export(input: unknown) {
    await this.authorize(AUDITORIA_PERMISSION);
    const result = await this.repository.read(
      auditoriaFiltersSchema.parse(input),
      "export",
    );
    if (result.total > 10000) throw new AuditExportLimitError();
    return auditCsv(this.project(result));
  }
}
