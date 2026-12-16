"use client";

import { LoadingLabel } from "@/components/ui/loading-indicator";
import { fetchWithAccessContext } from "@/modules/auth/incorporacao/fetch-with-access-context";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import {
  IconArrowRight,
  IconBrowser,
  IconPencil,
  IconPower,
  IconSearch,
  IconTrash,
} from "@tabler/icons-react";
import { Badge } from "@/components/ui/badge";
import { Button, buttonClassName } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { toast } from "@/components/ui/toast";

type Portal = {
  id: string;
  nome: string;
  ativo: boolean;
  versao: number;
  versaoAcessos: number;
};
type AcaoPortal = "excluir" | "situacao";
type SituacaoSalva = Pick<Portal, "ativo" | "versao">;

const situacoes = ["Todos", "Ativos", "Inativos"] as const;
const classeLinkPortal =
  "rounded-lg px-2 py-2 font-medium hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus";
const classeAcaoPortal = "border-0 bg-transparent px-2.5 text-xs max-sm:px-2!";

function normalizarNome(nome: string) {
  return nome.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().trim();
}

export function PortalList({
  portais,
  podeCriar,
  podeEditar,
  podeExcluir,
  podeAlterarStatus,
  apenasAcessos,
}: {
  portais: Portal[];
  podeCriar: boolean;
  podeEditar: boolean;
  podeExcluir: boolean;
  podeAlterarStatus: boolean;
  apenasAcessos: boolean;
}) {
  const router = useRouter();
  const [busca, definirBusca] = useState("");
  const [situacao, definirSituacao] =
    useState<(typeof situacoes)[number]>("Ativos");
  const [alvo, definirAlvo] = useState<{
    portal: Portal;
    acao: AcaoPortal;
  } | null>(null);
  const [enviando, definirEnviando] = useState(false);
  const [excluidos, definirExcluidos] = useState<string[]>([]);
  const [situacoesSalvas, definirSituacoesSalvas] = useState<
    Record<string, SituacaoSalva>
  >({});
  const [erro, definirErro] = useState<{
    mensagem: string;
    desatualizado?: boolean;
  } | null>(null);
  const buscaRef = useRef<HTMLInputElement>(null);
  const cancelarRef = useRef<HTMLButtonElement>(null);
  const acionadorRef = useRef<HTMLButtonElement | null>(null);

  const disponiveis = portais
    .filter(({ id }) => !excluidos.includes(id))
    .map((portal) => {
      const salva = situacoesSalvas[portal.id];
      return salva && salva.versao > portal.versao
        ? { ...portal, ...salva }
        : portal;
    });
  const termo = normalizarNome(busca);
  const encontrados = disponiveis.filter(({ nome }) =>
    normalizarNome(nome).includes(termo),
  );
  const ativos = encontrados.filter(({ ativo }) => ativo).length;
  const contagens = {
    Todos: encontrados.length,
    Ativos: ativos,
    Inativos: encontrados.length - ativos,
  };
  const visiveis =
    situacao === "Todos"
      ? encontrados
      : encontrados.filter(({ ativo }) => ativo === (situacao === "Ativos"));
  const excluiPortal = alvo?.acao === "excluir";
  const portalAtivo = alvo?.portal.ativo;
  const rotuloAcao = excluiPortal
    ? "Excluir"
    : portalAtivo
      ? "Inativar"
      : "Ativar";
  const podeConfirmar = excluiPortal ? podeExcluir : podeAlterarStatus;

  function abrirConfirmacao(
    portal: Portal,
    acao: AcaoPortal,
    botao: HTMLButtonElement,
  ) {
    acionadorRef.current = botao;
    definirAlvo({ portal, acao });
  }

  function fecharConfirmacao() {
    definirAlvo(null);
    definirErro(null);
  }

  async function confirmarAcao() {
    if (!alvo || !podeConfirmar || enviando || erro?.desatualizado) return;
    definirEnviando(true);
    definirErro(null);
    const mensagemFalha = excluiPortal
      ? "Não foi possível excluir o portal."
      : "Não foi possível alterar a situação do portal.";
    try {
      const { id, ativo, versao, versaoAcessos } = alvo.portal;
      const url = `/api/gti/portais/${id}`;
      const resposta = await fetchWithAccessContext(excluiPortal ? url : `${url}/status`, {
        method: excluiPortal ? "DELETE" : "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          excluiPortal ? { versao, versaoAcessos } : { ativo: !ativo, versao },
        ),
      });
      if (!resposta.ok) {
        const dados = await resposta.json().catch(() => null);
        const desatualizado =
          resposta.status === 404 || resposta.status === 409;
        definirErro({
          mensagem: dados?.mensagem ?? mensagemFalha,
          desatualizado,
        });
        if (desatualizado) router.refresh();
        return;
      }
      if (excluiPortal) {
        definirExcluidos((ids) => [...ids, id]);
        acionadorRef.current = null;
        toast.success("Portal excluído.");
      } else {
        const dados: SituacaoSalva & { aviso: string | null } =
          await resposta.json();
        definirSituacoesSalvas((situacoes) => ({
          ...situacoes,
          [id]: { ativo: dados.ativo, versao: dados.versao },
        }));
        const mensagem = dados.ativo ? "Portal ativado." : "Portal inativado.";
        if (dados.aviso) toast.warning(dados.aviso, { title: mensagem });
        else toast.success(mensagem);
      }
      fecharConfirmacao();
      router.refresh();
    } catch {
      definirErro({
        mensagem: `${mensagemFalha} Confira a conexão.`,
      });
    } finally {
      definirEnviando(false);
    }
  }

  return (
    <section
      aria-labelledby="portais-cadastrados"
      className="rounded-2xl border border-border bg-surface"
    >
      <header className="space-y-4 border-b border-border p-4 sm:px-5">
        <h2 id="portais-cadastrados" className="text-lg font-semibold">
          Portais cadastrados
        </h2>
        <search
          aria-label="Filtrar portais"
          className="@container flex flex-wrap items-center justify-between gap-x-6 gap-y-3"
        >
          <div className="relative min-w-0 flex-[1_1_16rem]">
            <IconSearch
              aria-hidden="true"
              size={17}
              className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-muted"
            />
            <Input
              ref={buscaRef}
              type="search"
              name="nome"
              aria-label="Buscar pelo nome do portal"
              placeholder="Buscar pelo nome do portal"
              className="pl-9"
              value={busca}
              onChange={(event) => definirBusca(event.target.value)}
            />
          </div>
          <div
            role="group"
            aria-label="Situação do portal"
            className="flex w-full items-center gap-1.5 rounded-xl border border-border bg-background p-1 @min-[38rem]:w-80 @min-[38rem]:gap-2"
          >
            {situacoes.map((opcao) => (
              <Button
                key={opcao}
                variant="outline"
                aria-pressed={opcao === situacao}
                onClick={() => definirSituacao(opcao)}
                className="min-w-0 flex-1 border-transparent px-2! text-xs aria-pressed:border-accent-border aria-pressed:bg-accent-soft sm:px-3! sm:text-sm"
              >
                <span
                  className={
                    opcao === situacao ? "text-accent-foreground" : undefined
                  }
                >
                  {opcao}
                </span>
                <span
                  aria-hidden="true"
                  className="text-xs text-muted tabular-nums"
                >
                  {contagens[opcao]}
                </span>
              </Button>
            ))}
          </div>
        </search>
      </header>
      <p className="sr-only" role="status">
        {visiveis.length === 1
          ? "1 portal encontrado"
          : `${visiveis.length} portais encontrados`}
      </p>

      {visiveis.length > 0 ? (
        <ul className="divide-y divide-border px-4 sm:px-5">
          {visiveis.map((portal) => {
            const { id, nome, ativo } = portal;
            const cadastro = `/gti/portais/${id}`;
            const badge = (
              <Badge variant={ativo ? "success" : "neutral"}>
                {ativo ? "Ativo" : "Inativo"}
              </Badge>
            );
            if (!podeEditar && !podeExcluir && !podeAlterarStatus) {
              return (
                <li key={id} className="py-2">
                  <Link
                    href={
                      apenasAcessos
                        ? cadastro + "/perfis?origem=portais"
                        : cadastro
                    }
                    prefetch={apenasAcessos ? false : undefined}
                    className={`${classeLinkPortal} flex min-h-12 items-center gap-3`}
                  >
                    <span className="min-w-0 flex-1 wrap-anywhere">{nome}</span>{" "}
                    {badge}
                    <IconArrowRight
                      aria-hidden="true"
                      size={16}
                      className="shrink-0 text-muted"
                    />
                  </Link>
                </li>
              );
            }
            return (
              <li
                key={id}
                className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2 sm:flex-nowrap"
              >
                <Link
                  href={cadastro}
                  className={`${classeLinkPortal} min-w-0 basis-full wrap-anywhere sm:flex-1 sm:basis-auto`}
                >
                  {nome}
                </Link>
                <div className="ml-auto flex max-w-full shrink-0 flex-wrap items-center justify-end gap-2">
                  {badge}
                  {podeAlterarStatus && (
                    <Button
                      variant="outline"
                      aria-label={`${ativo ? "Inativar" : "Ativar"} ${nome}`}
                      aria-haspopup="dialog"
                      className={classeAcaoPortal}
                      onClick={(event) =>
                        abrirConfirmacao(
                          portal,
                          "situacao",
                          event.currentTarget,
                        )
                      }
                    >
                      <IconPower aria-hidden="true" size={14} />
                      {ativo ? "Inativar" : "Ativar"}
                    </Button>
                  )}
                  {podeEditar && (
                    <Link
                      href={cadastro}
                      aria-label={`Editar ${nome}`}
                      className={buttonClassName("outline", classeAcaoPortal)}
                    >
                      <IconPencil aria-hidden="true" size={14} />
                      Editar
                    </Link>
                  )}
                  {podeExcluir && (
                    <Button
                      variant="outline"
                      aria-label={`Excluir ${nome}`}
                      aria-haspopup="dialog"
                      className={classeAcaoPortal}
                      onClick={(event) =>
                        abrirConfirmacao(portal, "excluir", event.currentTarget)
                      }
                    >
                      <IconTrash
                        aria-hidden="true"
                        size={14}
                        className="text-danger-foreground"
                      />
                      <span className="text-danger-foreground">Excluir</span>
                    </Button>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      ) : (
        <div className="space-y-2 px-5 py-8 text-center">
          <IconBrowser
            aria-hidden="true"
            size={28}
            className="mx-auto text-muted"
          />
          <p className="font-medium">
            {disponiveis.length
              ? "Nenhum portal encontrado."
              : "Nenhum portal cadastrado."}
          </p>
          {disponiveis.length > 0 ? (
            <Button
              variant="outline"
              onClick={() => {
                definirBusca("");
                definirSituacao("Todos");
                buscaRef.current?.focus();
              }}
            >
              Limpar filtros
            </Button>
          ) : podeCriar ? (
            <p className="text-sm text-muted">
              Selecione Novo portal para criar o primeiro rascunho.
            </p>
          ) : null}
        </div>
      )}

      <Dialog
        open={alvo !== null && podeConfirmar}
        disablePointerDismissal
        onOpenChange={(aberto) => {
          if (!aberto && !enviando) fecharConfirmacao();
        }}
      >
        <DialogContent
          className="max-w-md"
          initialFocus={cancelarRef}
          finalFocus={() =>
            acionadorRef.current?.isConnected
              ? acionadorRef.current
              : buscaRef.current
          }
        >
          <DialogHeader>
            <DialogTitle>{rotuloAcao} portal?</DialogTitle>
          </DialogHeader>
          <div className="min-h-0 space-y-3 overflow-y-auto px-5 py-4 sm:px-7">
            <DialogDescription className="wrap-anywhere">
              O portal <strong>{alvo?.portal.nome}</strong>
              {excluiPortal
                ? ", seus itens, locais e vínculos com perfis serão excluídos permanentemente."
                : portalAtivo
                  ? " deixará de aparecer em todos os locais. Os vínculos de acesso serão preservados."
                  : " ficará disponível para os perfis ativos vinculados nos locais cadastrados."}
            </DialogDescription>
            <p role="status" className="sr-only">
              {enviando &&
                (excluiPortal
                  ? "Excluindo o portal."
                  : "Alterando a situação do portal.")}
            </p>
            {erro && (
              <p role="alert" className="text-sm text-danger-foreground">
                {erro.mensagem}
              </p>
            )}
          </div>
          <div className="flex shrink-0 flex-wrap justify-end gap-2 border-t border-border p-5 sm:px-7">
            <DialogClose
              ref={cancelarRef}
              render={<Button variant="outline" disabled={enviando} />}
            >
              Cancelar
            </DialogClose>
            <Button
              variant={excluiPortal ? "outline" : "default"}
              className={excluiPortal ? "border-danger/50" : undefined}
              disabled={enviando || erro?.desatualizado}
              onClick={() => void confirmarAcao()}
            >
              <span
                className={excluiPortal ? "text-danger-foreground" : undefined}
              >
                {enviando ? <LoadingLabel>Aguarde…</LoadingLabel> : `${rotuloAcao} portal`}
              </span>
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </section>
  );
}
