import type { AuditoriaItem } from "./consulta.service";

function cell(value: unknown): string {
  let text =
    value == null
      ? ""
      : typeof value === "object"
        ? JSON.stringify(value)
        : String(value);
  if (/^[\s\uFEFF]*[=+@-]/u.test(text) || /^[\t\r\n]/u.test(text))
    text = `'${text}`;
  return `"${text.replaceAll('"', '""')}"`;
}
export function auditCsv(items: AuditoriaItem[]): string {
  const headers = [
    "ID",
    "Módulo",
    "Data UTC",
    "Executor",
    "ID executor",
    "Usuário incorporado",
    "Ação",
    "Entidade",
    "ID entidade",
    "Resumo",
    "Criticidade",
    "Retenção",
    "Meses",
    "Expira em UTC",
    "Correlação",
    "Versão",
    "Campos alterados",
    "Antes",
    "Depois",
  ];
  const rows = items.map((e) => [
    e.id,
    "ADMIN",
    e.createdAt,
    e.executor,
    e.usuarioId,
    e.incorporado,
    e.acao,
    e.entidade,
    e.entidadeId,
    e.resumo,
    e.criticidade,
    e.retencao?.situacao,
    e.retencao?.meses,
    e.retencao?.expiraEm,
    e.requestId,
    e.versaoEntidade,
    e.camposAlterados,
    e.dadosAnteriores,
    e.dadosNovos,
  ]);
  return (
    "\uFEFF" +
    [headers, ...rows].map((row) => row.map(cell).join(";")).join("\r\n") +
    "\r\n"
  );
}
