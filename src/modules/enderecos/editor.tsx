"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { IconArrowLeft, IconDeviceFloppy, IconX } from "@tabler/icons-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Combobox } from "@/components/ui/combobox";
import { LoadingLabel } from "@/components/ui/loading-indicator";
import { toast } from "@/components/ui/toast";
import { PageContainer } from "@/core/layout/page-container";
import { fetchWithAccessContext } from "@/modules/auth/incorporacao/fetch-with-access-context";
import { Cartao, destino } from "./cartao";
import {
  Estado,
  Publicar,
  Situacao,
  gravar,
  rota,
  api,
  type Direitos,
} from "./gestao";
import { dadosSchema, type Cadastro, type Opcao } from "./service";
import type { EnderecoRepository } from "./repository";

const caixa =
  "min-w-0 space-y-4 rounded-2xl border border-border bg-surface p-4 sm:p-5";
const titulo = "text-lg font-semibold";
function Vinculos({
  tipo,
  valor,
  atualizar,
  editar,
}: {
  tipo: "clientes" | "contratos";
  valor: Opcao[];
  atualizar: (v: Opcao[]) => void;
  editar: boolean;
}) {
  const nome = tipo === "clientes" ? "Cliente" : "Contrato";
  const [q, buscar] = useState(""),
    [aberto, abrir] = useState(false),
    [itens, setItens] = useState<Opcao[]>([]),
    [msg, setMsg] = useState("");
  useEffect(() => {
    if (!aberto) return;
    const controle = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const r = await fetchWithAccessContext(
          api + "?" + new URLSearchParams({ tipo, q }),
          { signal: controle.signal },
        );
        if (!r.ok) throw Error();
        const lista = await r.json();
        if (!controle.signal.aborted) {
          setItens(lista);
          setMsg("Nenhum resultado.");
        }
      } catch {
        if (!controle.signal.aborted)
          setMsg("Falha na consulta. Reabra para tentar novamente.");
      }
    }, 250);
    return () => {
      clearTimeout(timer);
      controle.abort();
    };
  }, [q, aberto, tipo]);
  function pesquisar(v: string) {
    buscar(v);
    setItens([]);
    setMsg("Buscando…");
  }
  return (
    <div className="min-w-0 space-y-2">
      <p className="text-sm font-medium">{nome}</p>
      {editar && (
        <Combobox
          key={valor.map((v) => v.id).join()}
          name={tipo}
          ariaLabel={nome}
          placeholder={"Buscar " + nome.toLowerCase()}
          onSearch={pesquisar}
          onOpenChange={(v) => {
            abrir(v);
            if (v) pesquisar("");
          }}
          emptyMessage={msg}
          options={itens
            .filter((i) => !valor.some((v) => v.id === i.id))
            .map((i) => ({ value: i.id, label: i.nome }))}
          onChange={(id) => {
            const item = itens.find((i) => i.id === id);
            if (item) atualizar([...valor, item]);
          }}
        />
      )}
      {!editar && !valor.length && (
        <p className="text-sm text-secondary">Sem vínculo</p>
      )}
      {valor.map((v) => (
        <div
          key={v.id}
          className="flex items-center justify-between gap-2 rounded-lg bg-surface-muted p-2 text-sm wrap-anywhere"
        >
          {v.nome}
          {!v.ativo && " (inativo)"}
          {editar && (
            <button
              type="button"
              className="cursor-pointer p-2"
              aria-label={"Remover " + v.nome}
              onClick={() => atualizar(valor.filter((i) => i.id !== v.id))}
            >
              <IconX size={16} />
            </button>
          )}
        </div>
      ))}
    </div>
  );
}
const inicial = {
  nome: "",
  cep: "",
  logradouro: "",
  numero: "",
  bairro: "",
  complemento: "",
  cidade: "",
  uf: "",
  mapa: "",
};
function campos(d: Cadastro | null) {
  const base = { ...inicial };
  if (d)
    for (const k of Object.keys(base) as (keyof typeof base)[])
      base[k] = d[k] ?? "";
  return {
    ...base,
    clientes: d?.clientes ?? [],
    contratos: d?.contratos ?? [],
  };
}
export function Editor({
  editar,
  alterar,
  estados,
  cadastro,
  historico,
}: Direitos & {
  cadastro: Cadastro | null;
  historico: Awaited<ReturnType<EnderecoRepository["historico"]>>;
}) {
  const router = useRouter(),
    query = useSearchParams().toString();
  const [dados, setDados] = useState(() => campos(cadastro));
  const [cepMsg, setCepMsg] = useState(""),
    [ocupado, setOcupado] = useState(false),
    [erro, setErro] = useState("");
  const sujo = JSON.stringify(dados) !== JSON.stringify(campos(cadastro));
  const cep = dados.cep;
  useEffect(() => {
    if (!editar || cep.length !== 8 || cep === cadastro?.cep) return;
    const controle = new AbortController();
    const timer = setTimeout(async () => {
      setCepMsg("Consultando CEP…");
      try {
        const r = await fetchWithAccessContext(api + "?tipo=cep&q=" + cep, {
          signal: controle.signal,
        });
        if (!r.ok) throw Error();
        const resultado = await r.json();
        if (controle.signal.aborted) return;
        if (!resultado) {
          setCepMsg("CEP não encontrado. Preencha manualmente.");
          return;
        }
        setDados((v) => {
          if (v.cep !== cep) return v;
          const novo = { ...v };
          for (const k of ["logradouro", "bairro", "cidade", "uf"] as const)
            if (resultado[k] && !v[k]) novo[k] = resultado[k];
          return novo;
        });
        setCepMsg("CEP consultado. Confira os campos preenchidos.");
      } catch {
        if (!controle.signal.aborted)
          setCepMsg("Consulta indisponível. Preencha manualmente.");
      }
    }, 350);
    return () => {
      clearTimeout(timer);
      controle.abort();
    };
  }, [cep, cadastro?.cep, editar]);
  useEffect(() => {
    if (!sujo) return;
    function sair(e: BeforeUnloadEvent) {
      e.preventDefault();
      e.returnValue = true;
    }
    function clicar(e: MouseEvent) {
      if (
        e.target instanceof Element &&
        e.target.closest("a[href]:not([target])") &&
        !window.confirm("Descartar alterações não salvas?")
      ) {
        e.preventDefault();
        e.stopPropagation();
      }
    }
    window.addEventListener("beforeunload", sair);
    document.addEventListener("click", clicar, true);
    return () => {
      window.removeEventListener("beforeunload", sair);
      document.removeEventListener("click", clicar, true);
    };
  }, [sujo]);
  async function salvar() {
    const r = dadosSchema.safeParse({
      ...dados,
      clientes: dados.clientes.map((c) => c.id),
      contratos: dados.contratos.map((c) => c.id),
    });
    if (!r.success) {
      setErro(
        r.error.issues
          .map((i) => i.path.join(".") + " — " + i.message)
          .join(" "),
      );
      return;
    }
    setOcupado(true);
    setErro("");
    try {
      const novo = await gravar({
        acao: "salvar",
        dados: r.data,
        ref: cadastro
          ? { id: cadastro.id, versao: cadastro.versao }
          : undefined,
      });
      toast.success(cadastro ? "Endereço salvo." : "Rascunho criado.");
      if (!cadastro) router.replace(rota + "/" + novo.id + "?" + query);
      router.refresh();
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Não foi possível salvar.");
      setOcupado(false);
    }
  }
  function campo(
    k: keyof typeof inicial,
    label: string,
    classe = "",
    placeholder = "",
  ) {
    return (
      <label className={"min-w-0 space-y-2 text-sm font-medium " + classe}>
        <span className="block">{label}</span>
        <Input
          value={dados[k]}
          placeholder={placeholder}
          disabled={!editar || ocupado}
          maxLength={k === "mapa" ? 4096 : k === "numero" ? 30 : 160}
          inputMode={k === "cep" ? "numeric" : undefined}
          onChange={(e) => {
            let valor = e.target.value;
            if (k === "cep") {
              valor = valor.replace(/\D/g, "").slice(0, 8);
              setCepMsg("");
            }
            setDados((v) => ({ ...v, [k]: valor }));
          }}
        />
        {k === "cep" && cepMsg && (
          <span role="status" className="text-xs text-secondary">
            {cepMsg}
          </span>
        )}
      </label>
    );
  }
  const href = destino(dados);
  return (
    <PageContainer>
      <div>
        <Link
          href={rota + "?" + query}
          className="mb-3 inline-flex items-center gap-2 text-sm text-secondary hover:underline"
        >
          <IconArrowLeft size={16} />
          Gestão de endereços
        </Link>
        <h1 className="text-3xl font-semibold tracking-tight wrap-anywhere">
          {cadastro?.nome ?? "Novo endereço"}
        </h1>
      </div>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void salvar();
        }}
        className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_20rem]"
      >
        <div className="min-w-0 space-y-5">
          <section className={caixa}>
            <h2 className={titulo}>Unidade e endereço</h2>
            <div className="grid gap-4 sm:grid-cols-6">
              {campo(
                "nome",
                "Nome da unidade",
                "sm:col-span-4",
                "Ex. Guabiraba",
              )}
              {campo("cep", "CEP", "sm:col-span-2", "00000000")}
              {campo("logradouro", "Logradouro", "sm:col-span-4")}
              {campo("numero", "Número", "sm:col-span-2", "Ex. 305 F ou S/N")}
              {campo("bairro", "Bairro", "sm:col-span-3")}
              {campo("complemento", "Complemento (opcional)", "sm:col-span-3")}
              {campo("cidade", "Cidade", "sm:col-span-4")}
              <div className="space-y-2 text-sm font-medium sm:col-span-2">
                Estado
                <Estado
                  estados={estados}
                  uf={dados.uf}
                  disabled={!editar || ocupado}
                  onChange={(uf) => setDados((v) => ({ ...v, uf }))}
                />
              </div>
            </div>
          </section>
          <section className={caixa}>
            <div className="flex flex-wrap justify-between gap-2">
              <h2 className={titulo}>Localização no mapa</h2>
              {href && (
                <a
                  href={href}
                  className="text-sm underline"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  Conferir no Maps ↗
                </a>
              )}
            </div>
            {campo(
              "mapa",
              "Link do Google Maps",
              "block",
              "Cole o link da unidade",
            )}
          </section>
          <section className={caixa}>
            <h2 className={titulo}>Vínculos com Licitações</h2>
            <p className="text-sm text-secondary">
              Você pode salvar o endereço sem cliente ou contrato.
            </p>
            <div className="grid gap-4 sm:grid-cols-2">
              {(["clientes", "contratos"] as const).map((tipo) => (
                <Vinculos
                  key={tipo}
                  tipo={tipo}
                  valor={dados[tipo]}
                  editar={editar && !ocupado}
                  atualizar={(itens) =>
                    setDados((v) => ({ ...v, [tipo]: itens }))
                  }
                />
              ))}
            </div>
          </section>
          {cadastro && (
            <details className={caixa}>
              <summary className="cursor-pointer font-semibold">
                Histórico de alterações
              </summary>
              {historico.map((e) => (
                <div key={e.id} className="text-sm wrap-anywhere">
                  <strong>{e.acao}</strong> ·{" "}
                  {new Date(e.data).toLocaleString("pt-BR", {
                    timeZone: "America/Sao_Paulo",
                  })}
                  <p>
                    {e.autor}
                    {e.incorporado && " em nome de " + e.incorporado}
                  </p>
                  <p className="text-secondary">{e.campos}</p>
                </div>
              ))}
            </details>
          )}
        </div>
        <div className="flex min-w-0 flex-col gap-5 xl:sticky xl:top-4">
          <section className={caixa + " order-last xl:order-first"}>
            <div className="flex items-center justify-between">
              <h2 className={titulo}>Publicação</h2>
              <Situacao valor={cadastro?.situacao ?? "RASCUNHO"} />
            </div>
            <p className="text-sm text-secondary">
              {cadastro?.situacao === "ATIVO"
                ? "As alterações salvas ficam visíveis para todos os colaboradores."
                : "A unidade só aparece no menu geral após a ativação."}
            </p>
            {erro && (
              <p role="alert" className="text-sm text-danger">
                {erro}
              </p>
            )}
            <div className="grid gap-3">
              {editar && (
                <Button type="submit" disabled={ocupado || !sujo}>
                  {ocupado ? (
                    <LoadingLabel>Salvando…</LoadingLabel>
                  ) : (
                    <>
                      <IconDeviceFloppy size={17} />
                      {cadastro ? "Salvar alterações" : "Salvar rascunho"}
                    </>
                  )}
                </Button>
              )}
              {cadastro && alterar && (
                <Publicar d={cadastro} disabled={sujo || ocupado} />
              )}
              {!cadastro && (
                <Link
                  className="text-center text-sm underline"
                  href={rota + "?" + query}
                >
                  Cancelar
                </Link>
              )}
            </div>
          </section>
          <section className="space-y-3">
            <h2 className={titulo}>Prévia no menu geral</h2>
            <Cartao d={dados} />
          </section>
        </div>
      </form>
    </PageContainer>
  );
}
