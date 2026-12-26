"use client";
import { useMemo, useRef, useState } from "react";
import { withCorrelationId } from "@/core/http/correlation-message";
import {
  IconUpload,
  IconUsersPlus,
  IconFileSpreadsheet,
  IconFileTypeCsv,
  IconDownload,
  IconCheck,
  IconX,
  IconListCheck,
  IconCloudUpload,
  IconArrowRight,
  IconInfoCircle,
  IconTrash,
} from "@tabler/icons-react";
import { useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { LoadingLabel } from "@/components/ui/loading-indicator";
import { fetchWithAccessContext } from "@/modules/auth/incorporacao/fetch-with-access-context";
import { funcionarioQueryKeys } from "../funcionarios.queries";
import { limiteBytes, limiteMiB, type Relatorio } from "../importacao/tipos";

import {
  numero,
  resumir,
  ResultadoImportacao,
  RevisaoImportacao,
} from "./revisao-importacao";

const endpoint = "/api/rh-dp/funcionarios/importar";

const etapas = ["Arquivo", "Revisão", "Resultado"];
function Progresso({ etapa }: { etapa: number }) {
  return (
    <ol
      aria-label="Etapas da importação"
      className="mt-5 flex items-center gap-2 text-xs font-semibold sm:gap-3"
    >
      {etapas.map((texto, i) => (
        <li
          key={texto}
          aria-current={i === etapa ? "step" : undefined}
          className={
            "flex items-center gap-1.5 sm:gap-2 " +
            (i
              ? "grow before:mr-0.5 before:h-px before:grow before:bg-border "
              : "") +
            (i < etapa
              ? "text-success-foreground"
              : i === etapa
                ? "text-accent-foreground"
                : "text-muted")
          }
        >
          <span
            aria-hidden
            className={
              "grid size-5 place-items-center rounded-full border text-[11px] sm:size-6 " +
              (i < etapa
                ? "border-success/40 bg-success-soft"
                : i === etapa
                  ? "border-accent-border bg-accent-soft"
                  : "border-border-strong")
            }
          >
            {i < etapa ? <IconCheck size={14} /> : i + 1}
          </span>
          {texto}
        </li>
      ))}
    </ol>
  );
}

export function ImportarFuncionarios() {
  const client = useQueryClient();
  const [open, setOpen] = useState(false);
  const [file, setFile] = useState<File>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<Relatorio & { ignorarPrazo: boolean }>();
  const [ignorarPrazo, setIgnorarPrazo] = useState(false);
  const [aceitaParcial, setAceitaParcial] = useState(false);
  const recalculando = busy && result && result.ignorarPrazo !== ignorarPrazo;
  const [revisando, setRevisando] = useState(false);
  const seletor = useRef<HTMLInputElement>(null);
  const resumo = useMemo(() => resumir(result?.linhas ?? []), [result]);
  const parcial =
    !!result?.token &&
    !result.lote &&
    resumo.erros > 0 &&
    resumo.quantidade > 0;
  const faltaConfirmar = parcial && !aceitaParcial;
  function escolher(f?: File) {
    setIgnorarPrazo(false);
    setRevisando(false);
    setError(
      f && (!/\.(xlsx|csv)$/i.test(f.name) || !f.size || f.size > limiteBytes)
        ? `Escolha um CSV ou XLSX não vazio de até ${limiteMiB} MiB.`
        : "",
    );
    setFile(f);
    setResult(undefined);
  }
  async function enviar(token?: string, ignorar = ignorarPrazo) {
    if (!file || busy || result?.lote) return;
    if (token && faltaConfirmar) return;
    if (!token) setAceitaParcial(false);
    setBusy(true);
    setError("");
    try {
      const res = await fetchWithAccessContext(endpoint, {
        method: "POST",
        headers: {
          "X-Arquivo": encodeURIComponent(file.name),
          "X-Importacao": token ? "confirmar" : "previa",
          ...(ignorar ? { "X-Ignorar-Prazo-Experiencia": "1" } : {}),
          ...(token ? { "X-Previa": token } : {}),
        },
        body: file,
      });
      const data = await res.json();
      if (!res.ok) {
        setError(withCorrelationId(data.mensagem, data.correlationId));
        setIgnorarPrazo(false);
        setResult(undefined);
        return;
      }
      setResult({ ...data, ignorarPrazo: ignorar });
      if (data.lote)
        void client.invalidateQueries({ queryKey: funcionarioQueryKeys.all });
    } catch {
      setIgnorarPrazo(false);
      setError(
        "A conexão falhou. Confira a listagem e gere outra prévia antes de tentar novamente.",
      );
      setResult(undefined);
    } finally {
      setBusy(false);
    }
  }
  async function baixar(tipo: string) {
    setError("");
    try {
      const res = await fetchWithAccessContext(endpoint + "?modelo=" + tipo);
      if (!res.ok) throw new Error();
      const a = document.createElement("a");
      a.href = URL.createObjectURL(await res.blob());
      a.download = "funcionarios." + tipo;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 10000);
    } catch {
      setError("Não foi possível baixar o modelo. Tente novamente.");
    }
  }

  const confirmado = !!result?.lote;
  const mostrarOpcaoPrazo =
    result &&
    !confirmado &&
    (result.ignorarPrazo ||
      result.linhas.some(
        (linha) =>
          linha.acao === "Erro" &&
          linha.celula?.campo === "Prazo de experiência",
      ));
  const etapa = !result ? 0 : confirmado && !revisando ? 2 : 1;
  const Icone = [IconUsersPlus, IconListCheck, IconFileSpreadsheet][etapa];
  const titulo = [
    "Importar funcionários",
    confirmado ? "Revisar relatório" : "Revisar importação",
    "Resultado da importação",
  ][etapa];
  function fechar() {
    if (!busy) {
      setOpen(false);
      escolher();
    }
  }
  const aviso = confirmado
    ? "Consulta do lote já importado."
    : !result?.token
      ? "Nenhuma alteração disponível para confirmar."
      : resumo.erros
        ? resumo.erros === 1
          ? "1 linha com erro fica de fora."
          : numero(resumo.erros) + " linhas com erro ficam de fora."
        : "A confirmação vale para todo o arquivo.";
  return (
    <>
      <Button variant="outline" onClick={() => setOpen(true)}>
        <IconUpload size={18} aria-hidden />
        Importar funcionários
      </Button>
      <Dialog
        open={open}
        onOpenChange={(value) => {
          if (!value) fechar();
        }}
      >
        <DialogContent
          className={
            etapa === 1
              ? "max-w-[900px]!"
              : etapa === 2
                ? "max-w-[640px]!"
                : "max-w-[688px]!"
          }
        >
          <div key={etapa} className="min-h-0 overflow-y-auto">
            <header className="p-4 sm:px-6 sm:py-5">
              <div className="flex items-center gap-3">
                <span className="hidden size-11 shrink-0 place-items-center rounded-xl bg-accent-soft text-accent-foreground sm:grid">
                  <Icone size={23} aria-hidden />
                </span>
                <div className="min-w-0 grow">
                  <DialogTitle className="tracking-tight">{titulo}</DialogTitle>
                  {etapa === 1 && (
                    <DialogDescription className="mt-1 text-[13px]! [overflow-wrap:anywhere]">
                      <IconFileSpreadsheet
                        className="mr-1 inline"
                        size={16}
                        aria-hidden
                      />
                      {file?.name} · {numero(resumo.total)}{" "}
                      {resumo.total === 1 ? "linha" : "linhas"}
                    </DialogDescription>
                  )}
                </div>
                <Button
                  variant="ghost"
                  className="size-8 min-h-8! shrink-0 self-start p-0! text-muted"
                  aria-label="Fechar"
                  disabled={busy}
                  onClick={fechar}
                >
                  <IconX aria-hidden size={19} />
                </Button>
              </div>
              <Progresso etapa={etapa} />
            </header>
            {mostrarOpcaoPrazo && (
              <div className="mx-4 flex items-start gap-3 border-t border-border py-3 sm:mx-6">
                <Checkbox
                  id="ignorar-prazo-experiencia"
                  checked={ignorarPrazo}
                  disabled={busy}
                  onCheckedChange={(checked) => {
                    setIgnorarPrazo(checked);
                    void enviar(undefined, checked);
                  }}
                />
                <label
                  htmlFor="ignorar-prazo-experiencia"
                  className="cursor-pointer text-sm font-medium"
                >
                  Ignorar prazo de experiência em dias
                  <span className="mt-0.5 block text-xs font-normal text-muted">
                    As datas e a prorrogação continuam na importação. O prazo já
                    cadastrado será mantido.
                  </span>
                </label>
              </div>
            )}
            {!result ? (
              <div className="grid gap-5 px-4 pb-5 sm:grid-cols-[1.3fr_1fr] sm:px-6 sm:pb-6">
                <div
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={(e) => {
                    e.preventDefault();
                    if (!busy) escolher(e.dataTransfer.files[0]);
                  }}
                  className="flex min-h-52 min-w-0 flex-col items-center justify-center gap-1 rounded-xl border border-dashed border-border-strong bg-surface-muted px-4 py-5 text-center hover:border-accent-border"
                >
                  <Input
                    ref={seletor}
                    hidden
                    aria-label="Planilha de funcionários"
                    disabled={busy}
                    type="file"
                    accept=".xlsx,.csv"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) escolher(f);
                      e.target.value = "";
                    }}
                  />
                  {file ? (
                    <IconFileSpreadsheet
                      size={35}
                      aria-hidden
                      className="mb-2 text-accent-foreground"
                    />
                  ) : (
                    <IconCloudUpload
                      size={38}
                      aria-hidden
                      className="mb-2 text-accent-foreground"
                    />
                  )}
                  <h3 className="max-w-full font-semibold [overflow-wrap:anywhere]">
                    {file?.name ?? "Solte o arquivo aqui"}
                  </h3>
                  <p className="text-[13px] text-muted">
                    {file
                      ? numero(file.size) + " bytes"
                      : "XLSX ou CSV · até " + limiteMiB + " MiB"}
                  </p>
                  <div className="mt-3 flex items-center gap-1">
                    <Button
                      disabled={busy}
                      variant={file ? "outline" : "default"}
                      className="min-h-10!"
                      onClick={() => seletor.current?.click()}
                    >
                      {file ? "Trocar arquivo" : "Selecionar planilha"}
                    </Button>
                    {file && (
                      <Button
                        variant="ghost"
                        className="min-h-10! px-2!"
                        aria-label="Remover arquivo"
                        disabled={busy}
                        onClick={() => escolher()}
                      >
                        <IconTrash size={18} />
                      </Button>
                    )}
                  </div>
                </div>
                <div className="min-w-0 sm:pt-1">
                  <h3 className="font-semibold">Modelos de planilha</h3>
                  <p className="mt-1 mb-4 text-[13px] text-muted">
                    Escolha um formato para baixar e preencher.
                  </p>
                  {["xlsx", "csv"].map((t) => (
                    <Button
                      key={t}
                      variant="outline"
                      className="mt-2.5 min-h-13 w-full justify-start! text-left"
                      disabled={busy}
                      onClick={() => baixar(t)}
                    >
                      {t === "xlsx" ? (
                        <IconFileSpreadsheet
                          aria-hidden
                          className="text-success-foreground"
                        />
                      ) : (
                        <IconFileTypeCsv
                          aria-hidden
                          className="text-info-foreground"
                        />
                      )}
                      {t === "xlsx" ? "Excel · XLSX" : "CSV"}
                      <IconDownload
                        className="ml-auto text-muted"
                        aria-hidden
                        size={17}
                      />
                    </Button>
                  ))}
                </div>
              </div>
            ) : etapa === 1 ? (
              <RevisaoImportacao
                key={String(result.ignorarPrazo)}
                linhas={result.linhas}
                resumo={resumo}
                confirmado={confirmado}
              />
            ) : (
              <ResultadoImportacao resumo={resumo} nome={file?.name ?? ""} />
            )}
            {error && (
              <p
                role="alert"
                className="px-5 pb-4 text-sm text-danger-foreground"
              >
                {error}
              </p>
            )}
          </div>
          <footer className="flex shrink-0 flex-wrap items-center justify-end gap-1 border-t border-border bg-background/40 p-3 [&_button]:min-h-10! [&_button]:px-2! [&_button]:text-xs! sm:gap-2 sm:px-6 sm:py-4 sm:[&_button]:px-4! sm:[&_button]:text-sm!">
            {parcial ? (
              <div className="mr-auto flex w-full items-center gap-2.5 pb-2 sm:w-auto sm:pb-0">
                <Checkbox
                  id="importar-apenas-validas"
                  checked={aceitaParcial}
                  onCheckedChange={setAceitaParcial}
                  disabled={busy}
                  aria-describedby="aviso-importacao-parcial"
                />
                <div>
                  <label
                    htmlFor="importar-apenas-validas"
                    className="block cursor-pointer text-sm font-medium"
                  >
                    Importar apenas as linhas válidas
                  </label>
                  <p
                    id="aviso-importacao-parcial"
                    role="status"
                    className="mt-0.5 text-xs text-muted"
                  >
                    {recalculando ? "Recalculando prévia…" : aviso}
                  </p>
                </div>
              </div>
            ) : (
              etapa === 1 && (
                <p
                  role="status"
                  className="mr-auto flex w-full items-center gap-1.5 pb-1 text-xs text-muted sm:w-auto sm:pb-0"
                >
                  <IconInfoCircle size={16} aria-hidden className="shrink-0" />
                  {recalculando ? "Recalculando prévia…" : aviso}
                </p>
              )
            )}
            {confirmado ? (
              <>
                {etapa === 2 && resumo.erros > 0 && (
                  <Button variant="outline" onClick={() => setRevisando(true)}>
                    Revisar erros
                  </Button>
                )}
                {revisando && (
                  <Button variant="outline" onClick={() => setRevisando(false)}>
                    Voltar ao resultado
                  </Button>
                )}
                <Button onClick={fechar}>Concluir</Button>
              </>
            ) : (
              <>
                <Button variant="ghost" disabled={busy} onClick={fechar}>
                  Cancelar
                </Button>
                {result && (
                  <Button
                    variant="outline"
                    disabled={busy}
                    onClick={() => escolher()}
                  >
                    Outro arquivo
                  </Button>
                )}
                {!result ? (
                  <Button
                    disabled={
                      busy ||
                      !file ||
                      !file.size ||
                      file.size > limiteBytes ||
                      !/\.(xlsx|csv)$/i.test(file.name)
                    }
                    onClick={() => enviar()}
                  >
                    {busy ? (
                      <LoadingLabel>Validando</LoadingLabel>
                    ) : (
                      <>
                        Ver prévia <IconArrowRight aria-hidden size={17} />
                      </>
                    )}
                  </Button>
                ) : (
                  result.token &&
                  resumo.quantidade > 0 && (
                    <Button
                      disabled={busy || faltaConfirmar}
                      onClick={() => enviar(result.token)}
                    >
                      {busy ? (
                        <LoadingLabel>
                          {recalculando ? "Validando" : "Importando"}
                        </LoadingLabel>
                      ) : (
                        <>
                          Importar {numero(resumo.quantidade)}{" "}
                          <IconArrowRight
                            className="hidden sm:block"
                            aria-hidden
                            size={17}
                          />
                        </>
                      )}
                    </Button>
                  )
                )}
              </>
            )}
          </footer>
        </DialogContent>
      </Dialog>
    </>
  );
}
