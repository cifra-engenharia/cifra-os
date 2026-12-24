import { fromBufferPromise } from "yauzl";
import { SaxesParser } from "saxes";
import { ErroImportacao, type Registro } from "./tipos";

// Só descompacta XML de dados. O tamanho real também é conferido pelo yauzl.
async function partes(buffer: Buffer) {
  const zip = await fromBufferPromise(buffer, {
    lazyEntries: true,
    validateEntrySizes: true,
  });
  const files = new Map<string, string>();
  let total = 0;
  try {
    if (zip.entryCount > 300)
      throw new ErroImportacao("Pasta de trabalho muito complexa.");
    for await (const entry of zip.eachEntry()) {
      const name = entry.fileName;
      if (
        !/^xl\/(workbook|sharedStrings|worksheets\/sheet\d+)\.xml$/.test(name)
      )
        continue;
      total += entry.uncompressedSize;
      if (total > 64 * 1024 * 1024 || files.has(name))
        throw new ErroImportacao(
          "Excel inválido ou maior que 64 MiB após expansão.",
        );
      const stream = await zip.openReadStreamPromise(entry);
      const chunks: Buffer[] = [];
      for await (const chunk of stream) chunks.push(chunk);
      files.set(name, Buffer.concat(chunks).toString("utf8"));
    }
  } finally {
    zip.close();
  }
  return files;
}
function xml() {
  const p = new SaxesParser({ xmlns: true });

  p.on("doctype", () => {
    throw new Error("DTD");
  });
  let tags = 0;
  p.on("opentagstart", () => {
    if (++tags > 4000000)
      throw new ErroImportacao(
        "O Excel é muito complexo. Exporte os dados em CSV.",
      );
  });

  return p;
}
export async function lerExcel(buffer: Buffer) {
  const files = await partes(buffer);
  const sheets = [...files.keys()].filter((n) => n.includes("worksheets/"));
  if (sheets.length !== 1)
    throw new ErroImportacao(
      "Envie um Excel com uma única aba de funcionários.",
    );
  const shared: string[] = [];
  let text = "",
    reading = false;
  const strings = xml();
  strings.on("opentag", (t) => {
    if (t.local === "si") text = "";
    reading = t.local === "t";
  });
  strings.on("text", (v) => {
    if (reading) text += v;
  });
  strings.on("closetag", (t) => {
    reading = false;
    if (t.local === "si") {
      if (shared.length > 1000000)
        throw new ErroImportacao(
          "O Excel contém muitos textos distintos. Exporte os dados em CSV.",
        );
      shared.push(text);
    }
  });
  strings.write(files.get("xl/sharedStrings.xml") ?? "<sst/>").close();
  const rows: Registro[] = [];
  let caracteres = 0;
  let row: Registro | undefined,
    index = -1,
    type = "",
    formula = false,
    previous = 0;
  const parser = xml();
  parser.on("opentag", ({ local: name, attributes: a }) => {
    if (name === "row") {
      const numero = Number(a.r?.value ?? previous + 1);
      if (
        !Number.isSafeInteger(numero) ||
        numero <= previous ||
        numero > 1048576
      )
        throw new Error("Linha");
      previous = numero;
      row = { numero, valores: [] };
    }
    if (name === "c") {
      const ref = /^([A-Z]{1,3})\d+$/.exec(a.r?.value ?? "");
      if (!row || !ref) throw new Error("Célula");
      index =
        [...ref[1]].reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0) - 1;
      type = a.t?.value ?? "n";
      text = "";
      formula = false;
    }
    if (name === "f") formula = true;
    reading = name === "v" || name === "t";
  });
  parser.on("text", (v) => {
    if (reading) text += v;
  });
  parser.on("closetag", ({ local: name }) => {
    reading = false;
    if (name === "c" && row && (text || formula)) {
      if (index > 26 || row.valores[index] !== undefined)
        throw new ErroImportacao(
          "Coluna inesperada na linha " + row.numero + ".",
        );
      let value = type === "s" ? shared[Number(text)] : text;
      if (value === undefined) throw new Error("Texto");
      if (formula || type === "e") value = "\u0000";
      else if (type === "n" && rows.length && /^\d+(\.0+)?$/.test(value))
        value = "\u0001" + value;
      caracteres += value.length;
      if (value.length > 32767 || caracteres > 32 * 1024 * 1024)
        throw new ErroImportacao(
          "O conteúdo das células excede o limite. Divida a planilha.",
        );
      row.valores[index] = value;
    }
    if (name === "row" && row) {
      if (row.valores.length) rows.push(row);
      row = undefined;
    }
  });
  parser.write(files.get(sheets[0])!).close();
  return {
    rows,
    oldCalendar: /date1904=["'](1|true)["']/.test(
      files.get("xl/workbook.xml") ?? "",
    ),
  };
}
