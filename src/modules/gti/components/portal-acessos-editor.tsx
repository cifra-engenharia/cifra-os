"use client";

import { LoadingLabel } from "@/components/ui/loading-indicator";
import { fetchWithAccessContext } from "@/modules/auth/incorporacao/fetch-with-access-context";

import { useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { IconBrowser, IconSearch, IconUsers } from "@tabler/icons-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { toast } from "@/components/ui/toast";
import { withCorrelationId } from "@/core/http/correlation-message";
import { estadosLotacao, isUfLotacao } from "@/core/lotacao/estados";
import type { SelecaoAcessos } from "../portal-acessos.repository";
import type { AlteracaoAcessos } from "../portal-acessos.service";

type Dados = { selecao: SelecaoAcessos; podeEditar: boolean };
type Opcao = SelecaoAcessos["opcoes"][number];

function normalizarBusca(texto: string) {
  return texto.normalize("NFD").replace(/\p{M}/gu, "").trim().toLowerCase();
}

function locaisTexto({ locais }: { locais: { uf: string; area: string }[] }) {
  return (
    locais
      .map(
        ({ uf, area }) =>
          `${isUfLotacao(uf) ? estadosLotacao[uf].nome : uf} · ${area === "OPERACIONAL" ? "Operacional" : "Comercial"}`,
      )
      .join(", ") || "Sem local cadastrado"
  );
}

class ErroAcessos extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

async function consultar<T>(
  url: string,
  alteracao?: AlteracaoAcessos,
): Promise<T> {
  const resposta = await fetchWithAccessContext(url, {
    cache: "no-store",
    ...(alteracao && {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(alteracao),
    }),
  });
  const dados = await resposta.json();
  if (!resposta.ok)
    throw new ErroAcessos(
      withCorrelationId(
        dados.mensagem ?? "Não foi possível concluir a operação.",
        dados.correlationId,
      ),
      resposta.status,
    );
  return dados;
}

export function PortalAcessosEditor({ inicial }: { inicial: Dados }) {
  const router = useRouter();
  const [{ selecao, podeEditar }, setDados] = useState(inicial);
  const [mudancas, setMudancas] = useState<Set<string>>(new Set());
  const [previa, setPrevia] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const [desatualizado, setDesatualizado] = useState(false);
  const [erro, setErro] = useState("");
  const [busca, setBusca] = useState("");
  const focoPendente = useRef<string>(null);
  const voltar = useRef<HTMLButtonElement>(null);
  const revisar = useRef<HTMLButtonElement>(null);
  const cabecalho = useRef<HTMLHeadingElement>(null);
  const porPortal = selecao.eixo === "portal";
  const mostrarColunas = !porPortal && podeEditar && selecao.opcoes.length > 0;
  const IconeVazio = porPortal ? IconUsers : IconBrowser;
  const titulo = porPortal ? "Perfis com acesso" : "Portais do perfil";
  const mensagemVazia = podeEditar
    ? porPortal
      ? "Nenhum perfil disponível para vincular."
      : selecao.alvo.ativo
        ? "Nenhum portal cadastrado."
        : "Nenhum acesso para remover deste perfil."
    : porPortal
      ? "Nenhum perfil possui acesso a este portal."
      : "Nenhum portal vinculado a este perfil.";
  const url = porPortal
    ? `/api/gti/portais/${selecao.alvo.id}/perfis`
    : `/api/gti/perfis/${selecao.alvo.id}/portais`;
  const opcoesAlteradas = selecao.opcoes.filter(({ id }) => mudancas.has(id));
  const adicoes = opcoesAlteradas.filter(({ vinculado }) => !vinculado);
  const remocoes = opcoesAlteradas.filter(({ vinculado }) => vinculado);
  const termo = normalizarBusca(busca);
  const portaisVisiveis = mostrarColunas
    ? selecao.opcoes.filter(({ nome }) => normalizarBusca(nome).includes(termo))
    : [];
  const grupos = [
    {
      id: "sem-vinculo",
      titulo: "Sem vínculo",
      comAcesso: false,
      vazio: "Nenhum portal sem vínculo.",
    },
    {
      id: "acesso-proposto",
      titulo: "Acesso proposto",
      comAcesso: true,
      vazio: "Nenhum portal com acesso proposto.",
    },
  ];

  async function recarregar() {
    setOcupado(true);
    setErro("");
    try {
      setDados(await consultar<Dados>(url));
      setMudancas(new Set());
      setDesatualizado(false);
      toast.success("Acessos atualizados.");
    } catch (erro) {
      setErro(
        erro instanceof ErroAcessos
          ? erro.message
          : "Não foi possível recarregar os acessos.",
      );
    } finally {
      setOcupado(false);
    }
  }

  async function salvar(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (ocupado || desatualizado || !opcoesAlteradas.length) return;
    const portais =
      selecao.eixo === "portal"
        ? [selecao.alvo]
        : selecao.opcoes.filter(({ id }) => mudancas.has(id));
    setErro("");
    setOcupado(true);
    try {
      await consultar<{ versao: number }>(url, {
        versao: selecao.versao,
        adicionar: adicoes.map(({ id }) => id),
        remover: remocoes.map(({ id }) => id),
        portais: portais.map(({ id, versao }) => ({ id, versao })),
      });
      setMudancas(new Set());
      setPrevia(false);
      toast.success("Alterações de acesso salvas.");
      router.refresh();
      try {
        setDados(await consultar<Dados>(url));
      } catch {
        setDesatualizado(true);
        setErro(
          "O salvamento foi concluído. Recarregue os acessos para conferir os vínculos atuais.",
        );
      }
    } catch (erro) {
      setDesatualizado(
        !(erro instanceof ErroAcessos) || [401, 403, 409].includes(erro.status),
      );
      setErro(
        erro instanceof ErroAcessos
          ? erro.message
          : "Não foi possível confirmar o salvamento. Confira os acessos antes de tentar novamente.",
      );
    } finally {
      setPrevia(false);
      setOcupado(false);
    }
  }

  function impacto(opcao: Opcao) {
    if (selecao.eixo === "portal") return locaisTexto(selecao.alvo);
    return "locais" in opcao ? locaisTexto(opcao) : "";
  }

  function renderizarOpcao(opcao: Opcao) {
    const alterada = mudancas.has(opcao.id);
    const statusId = `acesso-status-${opcao.id}`;
    const mudancaId = `acesso-mudanca-${opcao.id}`;
    const sinalizarMudanca = mostrarColunas && alterada;

    return (
      <li key={opcao.id} className="flex min-h-12 items-center gap-3">
        {podeEditar && (
          <Checkbox
            ref={(controle) => {
              if (controle && focoPendente.current === opcao.id) {
                focoPendente.current = null;
                controle.focus();
              }
            }}
            id={`acesso-${opcao.id}`}
            name="acessos"
            value={opcao.id}
            data-acesso-opcao={opcao.id}
            aria-describedby={
              sinalizarMudanca ? `${statusId} ${mudancaId}` : statusId
            }
            checked={opcao.vinculado !== alterada}
            disabled={ocupado || desatualizado}
            onCheckedChange={() => {
              if (
                mostrarColunas &&
                document.activeElement?.getAttribute("data-acesso-opcao") ===
                  opcao.id
              ) {
                focoPendente.current = opcao.id;
              }
              setErro("");
              setMudancas((anteriores) => {
                const proximas = new Set(anteriores);
                if (proximas.has(opcao.id)) proximas.delete(opcao.id);
                else proximas.add(opcao.id);
                return proximas;
              });
            }}
          />
        )}
        {podeEditar ? (
          <label
            htmlFor={`acesso-${opcao.id}`}
            className="flex min-h-12 min-w-0 grow items-center py-2"
          >
            <span className="min-w-0 wrap-anywhere font-medium">
              {opcao.nome}
            </span>
          </label>
        ) : (
          <span className="min-w-0 grow wrap-anywhere py-2 font-medium">
            {opcao.nome}
          </span>
        )}
        <div className="flex max-w-[45%] shrink-0 flex-wrap justify-end gap-1 py-2">
          <Badge id={statusId} variant={opcao.ativo ? "success" : "neutral"}>
            {opcao.ativo ? "Ativo" : "Inativo"}
          </Badge>
          {sinalizarMudanca && (
            <Badge id={mudancaId} variant="accent">
              {opcao.vinculado ? "A revogar" : "A conceder"}
            </Badge>
          )}
        </div>
      </li>
    );
  }

  const acao = desatualizado ? (
    <Button
      ref={revisar}
      variant="outline"
      disabled={ocupado}
      onClick={() => void recarregar()}
    >
      {ocupado
        ? <LoadingLabel>Carregando…</LoadingLabel>
        : mudancas.size
          ? "Recarregar e descartar seleção"
          : "Recarregar acessos"}
    </Button>
  ) : podeEditar && selecao.opcoes.length > 0 ? (
    <Button ref={revisar} type="submit" disabled={!mudancas.size || ocupado}>
      Revisar alterações
    </Button>
  ) : null;

  return (
    <>
      <header className="space-y-2">
        <h1
          ref={cabecalho}
          tabIndex={-1}
          className="text-3xl font-semibold tracking-tight"
        >
          {titulo}
        </h1>
        <div className="flex flex-wrap items-center gap-3">
          <p className="min-w-0 break-words font-medium">{selecao.alvo.nome}</p>
          <Badge variant={selecao.alvo.ativo ? "success" : "neutral"}>
            {selecao.alvo.ativo ? "Ativo" : "Inativo"}
          </Badge>
        </div>
        {selecao.eixo === "portal" && (
          <p className="text-sm text-muted">{locaisTexto(selecao.alvo)}</p>
        )}
        {podeEditar && selecao.eixo === "perfil" && !selecao.alvo.ativo && (
          <p className="text-sm text-muted">
            O perfil está inativo. Você pode remover acessos existentes.
          </p>
        )}
      </header>
      {erro && (
        <p
          role="alert"
          className="max-w-3xl break-words rounded-xl border border-danger/25 bg-danger-soft px-4 py-3 text-sm text-danger-foreground"
        >
          {erro}
        </p>
      )}
      <form
        onSubmit={(event) => {
          event.preventDefault();
          if (podeEditar && !ocupado && !desatualizado && mudancas.size)
            setPrevia(true);
        }}
        className={mostrarColunas ? "@container" : "max-w-3xl space-y-4"}
      >
        {mostrarColunas ? (
          <section
            aria-label="Seleção de portais"
            className="rounded-2xl border border-border bg-surface"
          >
            <div className="space-y-4 p-4 sm:p-5">
              <div className="relative">
                <IconSearch
                  aria-hidden="true"
                  size={18}
                  className="pointer-events-none absolute start-3 top-1/2 -translate-y-1/2 text-muted"
                />
                <Input
                  type="search"
                  aria-label="Buscar portal"
                  placeholder="Buscar portal"
                  className="ps-10"
                  value={busca}
                  onChange={(event) => setBusca(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter") event.preventDefault();
                  }}
                />
              </div>
              {portaisVisiveis.length > 0 ? (
                <fieldset
                  aria-label="Portais"
                  disabled={ocupado || desatualizado}
                  className="grid min-w-0 gap-4 @min-[50rem]:grid-cols-2"
                >
                  {grupos.map(({ id, titulo, comAcesso, vazio }) => {
                    const opcoes = portaisVisiveis.filter(
                      (opcao) =>
                        (opcao.vinculado !== mudancas.has(opcao.id)) ===
                        comAcesso,
                    );
                    return (
                      <section
                        key={id}
                        aria-labelledby={id}
                        className="min-w-0 rounded-xl border border-border"
                      >
                        <h2
                          id={id}
                          className="border-b border-border px-4 py-3 text-lg font-semibold"
                        >
                          {titulo}
                        </h2>
                        {opcoes.length > 0 ? (
                          <ul className="divide-y divide-border px-4">
                            {opcoes.map(renderizarOpcao)}
                          </ul>
                        ) : (
                          <p className="px-4 py-5 text-sm text-muted">
                            {vazio}
                          </p>
                        )}
                      </section>
                    );
                  })}
                </fieldset>
              ) : (
                <p
                  role="status"
                  className="px-4 py-5 text-center text-sm text-muted"
                >
                  Nenhum portal encontrado.
                </p>
              )}
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border p-4 sm:px-5">
              <p role="status" className="text-sm text-secondary">
                {mudancas.size === 1
                  ? "1 alteração pendente"
                  : `${mudancas.size} alterações pendentes`}
              </p>
              {acao}
            </div>
          </section>
        ) : (
          <>
            <section
              aria-labelledby="acessos-opcoes"
              className="rounded-2xl border border-border bg-surface"
            >
              <h2
                id="acessos-opcoes"
                className="border-b border-border px-4 py-4 text-lg font-semibold sm:px-5"
              >
                {porPortal ? "Perfis" : "Portais"}
              </h2>
              <fieldset
                aria-labelledby="acessos-opcoes"
                className="min-w-0"
                disabled={ocupado || desatualizado}
              >
                {selecao.opcoes.length ? (
                  <ul className="divide-y divide-border px-4 sm:px-5">
                    {selecao.opcoes.map(renderizarOpcao)}
                  </ul>
                ) : (
                  <div className="space-y-2 px-5 py-8 text-center">
                    <IconeVazio
                      aria-hidden="true"
                      className="mx-auto text-muted"
                      size={28}
                    />
                    <p className="font-medium">{mensagemVazia}</p>
                  </div>
                )}
              </fieldset>
            </section>
            {acao}
          </>
        )}
      </form>
      <Dialog
        open={previa}
        onOpenChange={(open) => {
          if (!ocupado) setPrevia(open);
        }}
      >
        <DialogContent
          initialFocus={voltar}
          finalFocus={() =>
            revisar.current?.disabled === false
              ? revisar.current
              : cabecalho.current
          }
        >
          <DialogHeader>
            <div className="space-y-1">
              <DialogTitle>Revisar alterações de acesso</DialogTitle>
              <DialogDescription>
                Confira os vínculos e locais afetados antes de salvar.
              </DialogDescription>
            </div>
          </DialogHeader>
          <form onSubmit={salvar} className="flex min-h-0 flex-col">
            <div className="min-h-0 space-y-4 overflow-y-auto overscroll-contain px-5 py-4 sm:px-7">
              {[
                { titulo: "Conceder acesso", opcoes: adicoes },
                { titulo: "Revogar acesso", opcoes: remocoes },
              ]
                .filter(({ opcoes }) => opcoes.length)
                .map(({ titulo, opcoes }) => (
                  <section key={titulo} className="space-y-2">
                    <h3 className="text-sm font-semibold">{titulo}</h3>
                    <ul className="space-y-2 border-l-2 border-border pl-3 text-sm">
                      {opcoes.map((opcao) => (
                        <li key={opcao.id} className="break-words">
                          <p>{opcao.nome}</p>
                          <p className="text-muted">{impacto(opcao)}</p>
                        </li>
                      ))}
                    </ul>
                  </section>
                ))}
            </div>
            <div className="flex shrink-0 flex-wrap justify-end gap-3 border-t border-border px-5 py-4 sm:px-7">
              <Button
                ref={voltar}
                variant="outline"
                disabled={ocupado}
                onClick={() => setPrevia(false)}
              >
                Voltar à seleção
              </Button>
              <Button type="submit" disabled={ocupado}>
                {ocupado ? <LoadingLabel>Salvando…</LoadingLabel> : "Salvar alterações"}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
