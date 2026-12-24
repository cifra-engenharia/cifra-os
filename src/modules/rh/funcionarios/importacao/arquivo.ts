import { parse } from "csv-parse/sync";
import { lerExcel } from "./excel";
import {
  chave,
  colunas,
  ErroImportacao,
  limiteBytes,
  limiteMiB,
  type Registro,
} from "./tipos";
const extras = [
  "e-mail",
  "Idade",
  "Centro de custo",
  "Banco/Agência",
  "Conta",
  "Digito",
  "CBO cargo atual",
];

function valor(raw: string, i: number, old: boolean) {
  if (!raw.startsWith("\u0001")) return raw.trim();
  const n = Number(raw.slice(1));
  if ([11, 12, 13, 15, 17].includes(i)) {
    if (n < 1 || n > 2958465 || (!old && n === 60)) return "inválida";
    return new Date((n + (old ? 1462 : n < 60 ? 1 : 0) - 25569) * 86400000)
      .toISOString()
      .slice(0, 10)
      .split("-")
      .reverse()
      .join("/");
  }
  return String(n).padStart(i === 8 ? 8 : i === 18 ? 11 : 0, "0");
}
export function selecionar([header, ...rows]: Registro[], old = false) {
  const names = Array.from(header?.valores ?? [], (v) => chave(v ?? ""));
  const required = names.length === 27 ? [...colunas, ...extras] : colunas;
  if (
    names.length !== required.length ||
    required.some((c) => !names.includes(chave(c)))
  )
    throw new ErroImportacao(
      "Confira o cabeçalho. Use o modelo de 20 colunas ou a planilha original de 27.",
    );
  // O cabeçalho continua compatível com os modelos, mas a lotação é manual.
  const indices = colunas
    .filter((c) => c !== "Cargo atual")
    .map((c) => names.indexOf(chave(c)));
  const result = rows
    .map(({ numero, valores }) => {
      const registro: Registro = { numero, valores: [] };
      registro.valores = indices.map((j, i) => {
        const raw = valores[j] ?? "";
        const normalizado = valor(raw, i, old);
        // Preserve a entrada antes de completar zeros, mantendo datas legíveis.
        const numerico = raw.startsWith("\u0001");
        const original = numerico ? raw.slice(1) : raw;
        if (
          original !== normalizado &&
          !(numerico && normalizado.includes("/"))
        ) {
          registro.originais ??= {};
          registro.originais[i] = original;
        }
        return normalizado;
      });
      return registro;
    })
    .filter((r) => r.valores.some(Boolean));
  if (!result.length)
    throw new ErroImportacao("A planilha não tem linhas de dados.");
  return result;
}
export async function lerArquivo(nome: string, buffer: Buffer) {
  if (buffer.length > limiteBytes || !buffer.length)
    throw new ErroImportacao(
      `Envie um arquivo não vazio de até ${limiteMiB} MiB.`,
    );
  try {
    if (/\.xlsx$/i.test(nome)) {
      const { rows, oldCalendar } = await lerExcel(buffer);
      return selecionar(rows, oldCalendar);
    }
    if (!/\.csv$/i.test(nome))
      throw new ErroImportacao("Use CSV ou Excel (.xlsx).");
    const text = new TextDecoder("utf-8", { fatal: true }).decode(buffer);
    if (/[\u0000\u0001]/.test(text)) throw new Error();
    const rows: Registro[] = [];
    parse(text, {
      delimiter: text.split(/\r?\n/, 1)[0].includes(";") ? ";" : ",",
      skip_empty_lines: true,
      trim: true,
      max_record_size: 32000,
      on_record: (valores: string[], info: { lines: number }) => {
        if (!rows.length || valores.some(Boolean))
          rows.push({ numero: info.lines, valores });
        return null;
      },
    });
    return selecionar(rows);
  } catch (e) {
    if (e instanceof ErroImportacao) throw e;
    throw new ErroImportacao(
      "Não foi possível ler o arquivo. Confira o formato, a quantidade de colunas e a codificação UTF-8 do CSV.",
    );
  }
}
