export type Aniversariante = {
  nome: string;
  fotoId: string | null;
  dia: number;
  mes: number;
};

const timeZone = "America/Sao_Paulo";
const relogio = new Intl.DateTimeFormat("pt-BR", {
  timeZone,
  day: "numeric",
  month: "numeric",
  hour: "numeric",
  hourCycle: "h23",
});
const dataLonga = new Intl.DateTimeFormat("pt-BR", {
  timeZone,
  dateStyle: "full",
});

export function calendario(agora: Date, nome: string | null) {
  const partes = relogio.formatToParts(agora);
  const numero = (tipo: string) =>
    Number(partes.find((p) => p.type === tipo)?.value);
  const hora = numero("hour");
  const cumprimento =
    hora < 5 || hora >= 18 ? "Boa noite" : hora < 12 ? "Bom dia" : "Boa tarde";
  const primeiro = nome?.trim().split(/\s+/)[0];
  const data = dataLonga.format(agora);
  return {
    dia: numero("day"),
    mes: numero("month"),
    data: data[0].toUpperCase() + data.slice(1),
    saudacao: primeiro
      ? cumprimento + ", " + primeiro + "!"
      : cumprimento + "!",
  };
}

export function gruposDoMes(
  pessoas: Aniversariante[],
  diaAtual: number | null,
) {
  const lista = [...pessoas].sort(
    (a, b) => a.dia - b.dia || a.nome.localeCompare(b.nome, "pt-BR"),
  );
  return {
    hoje: lista.filter((p) => p.dia === diaAtual),
    proximos: lista.filter((p) => diaAtual === null || p.dia > diaAtual),
    passados: lista.filter((p) => diaAtual !== null && p.dia < diaAtual),
  };
}
