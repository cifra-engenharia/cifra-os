import "server-only";
import { adminAuditReadSummary } from "@/core/audit/admin-audit";
import { ADMIN_NAVIGATION_PERMISSIONS as permissions } from "../navigation/admin-navigation.permissions";
import type { DashboardRepository } from "./dashboard.repository";

export class DashboardService {
  constructor(
    private readonly repository: DashboardRepository,
    private readonly authorize: (
      permission: string,
    ) => Promise<{ permissions: ReadonlySet<string> }>,
    private readonly clock = () => new Date(),
  ) {}

  async read() {
    const context = await this.authorize(permissions.dashboardVisualizar);
    const can = (permission: string) =>
      context.permissions.has("*") || context.permissions.has(permission);
    const usuarios = can(permissions.usuariosVisualizar);
    const pendencias = can(permissions.pendenciasVisualizar);
    const auditoria = can(permissions.auditoriaGerenciar);
    const fim = this.clock();
    const inicio = new Date(fim.getTime() - 168 * 60 * 60 * 1000);
    const snapshot =
      usuarios || pendencias || auditoria
        ? await this.repository.read({
            usuarios,
            pendencias,
            auditoria,
            inicio,
            fim,
          })
        : {};
    return {
      atualizadoEm: fim.toISOString(),
      inicio: inicio.toISOString(),
      capabilities: {
        criarUsuario: usuarios && can("admin.usuarios.criar"),
        perfis: can(permissions.perfisVisualizar),
      },
      ...(usuarios && snapshot.usuarios
        ? {
            usuarios: {
              total: snapshot.usuarios.total,
              porStatus: snapshot.usuarios.porStatus,
              aguardando: snapshot.usuarios.aguardando.map((u) => ({
                id: u.id,
                nome: u.funcionario?.nome ?? u.email,
                createdAt: u.createdAt.toISOString(),
              })),
            },
          }
        : {}),
      ...(pendencias && snapshot.pendencias
        ? {
            pendencias: {
              abertas: snapshot.pendencias.abertas,
              emAnalise: snapshot.pendencias.emAnalise,
              criticas: snapshot.pendencias.criticas,
              recentes: snapshot.pendencias.recentes.map((p) => ({
                id: p.id,
                modulo: p.modulo,
                descricao: p.descricao,
                status: p.status,
                createdAt: p.createdAt.toISOString(),
              })),
            },
          }
        : {}),
      ...(auditoria && snapshot.auditoria
        ? {
            auditoria: {
              total: snapshot.auditoria.total,
              alta: snapshot.auditoria.alta,
              eventos: snapshot.auditoria.eventos.map((e) => ({
                id: e.id,
                resumo:
                  adminAuditReadSummary(e.entidade, e.acao, e.resumo) ??
                  "Evento administrativo de alta criticidade",
                createdAt: e.createdAt.toISOString(),
              })),
            },
          }
        : {}),
    };
  }
}
export type DashboardData = Awaited<ReturnType<DashboardService["read"]>>;
