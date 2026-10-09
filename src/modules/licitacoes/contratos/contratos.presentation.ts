export function contratoLabel(contrato: {
  id: string;
  nomeFantasia: string | null;
  codigo: string | null;
}): string {
  return (
    contrato.nomeFantasia ||
    contrato.codigo ||
    `Contrato sem identificação — ${contrato.id}`
  );
}

export function contratoTermDays(
  start: Date | string | null,
  end: Date | string | null,
): number | null {
  if (!start || !end) return null;
  return (
    Math.floor(
      (new Date(end).getTime() - new Date(start).getTime()) / 86_400_000,
    ) + 1
  );
}
