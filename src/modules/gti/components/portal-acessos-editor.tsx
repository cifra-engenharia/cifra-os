"use client";

import { useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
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
import { withCorrelationId } from "@/core/http/correlation-message";
import type { SelecaoAcessos } from "../portal-acessos.repository";
import type { AlteracaoAcessos } from "../portal-acessos.service";

type Dados = { selecao: SelecaoAcessos; podeEditar: boolean };
type Opcao = SelecaoAcessos["opcoes"][number];
const estados: Record<string, string> = {
  AL: "Alagoas",
  PE: "Pernambuco",
  SE: "Sergipe",
};

function locaisTexto({ locais }: { locais: { uf: string; area: string }[] }) {
  return (
    locais
      .map(
        ({ uf, area }) =>
          `${estados[uf] ?? uf} · ${area === "OPERACIONAL" ? "Operacional" : "Comercial"}`,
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
  const resposta = await fetch(url, {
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
  const [aviso, setAviso] = useState("");
  const voltar = useRef<HTMLButtonElement>(null);
  const revisar = useRef<HTMLButtonElement>(null);
  const cabecalho = useRef<HTMLHeadingElement>(null);
  const porPortal = selecao.eixo === "portal";
  const titulo = porPortal ? "Perfis com acesso" : "Portais do perfil";
  const url = porPortal
    ? `/api/gti/portais/${selecao.alvo.id}/perfis`
    : `/api/gti/perfis/${selecao.alvo.id}/portais`;
  const opcoesAlteradas = selecao.opcoes.filter(({ id }) => mudancas.has(id));
  const adicoes = opcoesAlteradas.filter(({ vinculado }) => !vinculado);
  const remocoes = opcoesAlteradas.filter(({ vinculado }) => vinculado);

  async function recarregar() {
    setOcupado(true);
    setErro("");
    try {
      setDados(await consultar<Dados>(url));
      setMudancas(new Set());
      setDesatualizado(false);
      setAviso("Acessos atualizados.");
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
      setAviso("Alterações de acesso salvas.");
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

  return (
    <>
      <header className="space-y-2">
        <h1
          ref={cabecalho}
          tabIndex={-1}
          className="text-2xl font-semibold tracking-tight"
        >
          {titulo}
        </h1>
        <div className="flex flex-wrap items-center gap-3">
          <p className="break-words font-medium">{selecao.alvo.nome}</p>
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
      {aviso && (
        <p role="status" className="text-sm">
          {aviso}
        </p>
      )}
      {erro && (
        <p role="alert" className="text-sm text-destructive">
          {erro}
        </p>
      )}
      <form
        onSubmit={(event) => {
          event.preventDefault();
          if (podeEditar && !ocupado && !desatualizado && mudancas.size)
            setPrevia(true);
        }}
        className="max-w-3xl space-y-4"
      >
        <fieldset disabled={ocupado || desatualizado}>
          <legend className="mb-2 text-sm font-medium">
            {porPortal ? "Perfis" : "Portais"}
          </legend>
          {selecao.opcoes.length ? (
            <ul className="divide-y divide-border rounded-xl border border-border bg-surface px-4">
              {selecao.opcoes.map((opcao) => (
                <li key={opcao.id} className="flex min-h-12 items-center gap-3">
                  {podeEditar && (
                    <Checkbox
                      id={`acesso-${opcao.id}`}
                      name="acessos"
                      value={opcao.id}
                      checked={opcao.vinculado !== mudancas.has(opcao.id)}
                      disabled={ocupado || desatualizado}
                      onCheckedChange={() => {
                        setErro("");
                        setAviso("");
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
                      className="flex min-h-12 min-w-0 grow flex-wrap items-center gap-x-3 py-2"
                    >
                      <span className="min-w-0 break-words">{opcao.nome}</span>
                      {!opcao.ativo && (
                        <span className="text-sm text-muted">Inativo</span>
                      )}
                    </label>
                  ) : (
                    <span className="min-w-0 break-words py-2">
                      {opcao.nome}
                      {!opcao.ativo && (
                        <span className="ml-3 text-sm text-muted">Inativo</span>
                      )}
                    </span>
                  )}
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted">
              Nenhum vínculo ou opção disponível.
            </p>
          )}
        </fieldset>
        {podeEditar && !desatualizado && (
          <Button
            ref={revisar}
            type="submit"
            disabled={!mudancas.size || ocupado}
          >
            Revisar alterações
          </Button>
        )}
        {desatualizado && (
          <Button
            ref={revisar}
            variant="outline"
            disabled={ocupado}
            onClick={() => void recarregar()}
          >
            {ocupado
              ? "Carregando…"
              : mudancas.size
                ? "Recarregar e descartar seleção"
                : "Recarregar acessos"}
          </Button>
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
                {ocupado ? "Salvando…" : "Salvar alterações"}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
