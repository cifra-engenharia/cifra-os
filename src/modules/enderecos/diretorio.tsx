"use client";
import { useState, useSyncExternalStore } from "react";
import {
  IconLayoutGrid,
  IconList,
  IconMap2,
  IconChevronDown,
  IconChevronRight,
  IconX,
} from "@tabler/icons-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Drawer,
  DrawerBody,
  DrawerHeader,
  DrawerTitle,
  DrawerContent,
  DrawerClose,
} from "@/components/ui/drawer";
import { PageContainer } from "@/core/layout/page-container";
import { Mapa, EstadoDestacado } from "../gti/components/mapa-estados-catalogo";
import { estadosNoMapa } from "../gti/mapa-estados";
import { Acoes, Cartao } from "./cartao";
import { type Unidade, filtrar, formatar, rua, exibirCep } from "./service";

type Estado = { uf: string; nome: string };
function Detalhes({ d }: { d: Unidade }) {
  const [mostrar, setMostrar] = useState(false);
  const mapa = new URL(d.mapa);
  const embed =
    mapa.pathname === "/maps/embed"
      ? d.mapa
      : "https://www.google.com/maps?output=embed&q=" +
        encodeURIComponent(
          mapa.searchParams.get("q") ||
            mapa.searchParams.get("query") ||
            formatar(d),
        );
  return (
    <div className="space-y-5 wrap-anywhere">
      <div>
        <h2 className="text-2xl font-semibold">{d.nome}</h2>
        <p>
          {d.cidade} · {d.uf}
        </p>
      </div>
      <dl className="divide-y divide-border">
        {Object.entries({
          Endereço: rua(d),
          Bairro: d.bairro,
          "Cidade e estado": d.cidade + ", " + d.uf,
          CEP: exibirCep(d.cep),
        }).map(([k, v]) => (
          <div key={k} className="py-3">
            <dt className="text-sm text-secondary">{k}</dt>
            <dd className="font-medium">{v}</dd>
          </div>
        ))}
      </dl>
      <Button
        variant="outline"
        className="w-full"
        aria-expanded={mostrar}
        onClick={() => setMostrar(!mostrar)}
      >
        <IconMap2 size={18} />
        {mostrar ? "Ocultar mapa" : "Ver mapa"}
      </Button>
      {mostrar && (
        <>
          <iframe
            className="h-64 w-full rounded-xl"
            title={"Mapa de " + d.nome}
            referrerPolicy="no-referrer"
            src={embed}
          />
          {mapa.pathname !== "/maps/embed" && (
            <p className="text-sm text-secondary">
              Mapa por endereço. Confira o ponto indicado pela unidade em Abrir
              Maps.
            </p>
          )}
        </>
      )}
      <Acoes d={d} />
    </div>
  );
}
const telaPequena = () => window.matchMedia("(max-width: 1023px)");
function observarTela(notificar: () => void) {
  const tela = telaPequena();
  tela.addEventListener("change", notificar);
  return () => tela.removeEventListener("change", notificar);
}
function observarPreferencia(notificar: () => void) {
  window.addEventListener("storage", notificar);
  return () => window.removeEventListener("storage", notificar);
}
const padrao = () => false;
export function Diretorio({
  lista,
  estados,
  lotacao,
  usuario,
}: {
  lista: Unidade[];
  estados: Estado[];
  lotacao: string | null;
  usuario: string;
}) {
  const [uf, setUf] = useState(
    lotacao && lista.some((d) => d.uf === lotacao) ? lotacao : "",
  );
  const [q, setQ] = useState("");
  const [escolha, setCompacto] = useState<boolean>();
  const [painel, setPainel] = useState("");
  const mobile = useSyncExternalStore(
    observarTela,
    () => telaPequena().matches,
    padrao,
  );
  const chave = "cifra:enderecos:" + usuario;
  const preferencia = useSyncExternalStore(
    observarPreferencia,
    () => {
      try {
        return localStorage.getItem(chave) === "lista";
      } catch {
        return false;
      }
    },
    padrao,
  );
  const compacto = escolha ?? preferencia;
  const selecionado = lista.find((d) => d.id === painel);
  const resultados = filtrar(lista, uf, q);
  const atual = q.trim() ? "" : uf;
  const titulo = q.trim()
    ? "Resultados em todo o Brasil"
    : estados.find((e) => e.uf === atual)?.nome || "Todos os estados";
  const locais = [
    { nome: "Todos", uf: "" },
    ...estados.filter((e) => lista.some((d) => d.uf === e.uf)),
  ];
  function escolher(valor: string) {
    setUf(valor);
    setQ("");
    setPainel("");
  }
  const regiao = (
    <div className="overflow-hidden rounded-2xl border border-border bg-surface">
      <Mapa rotulo="Escolher estado" role="group">
        {(Object.keys(estadosNoMapa) as (keyof typeof estadosNoMapa)[]).map(
          (k) => {
            const estado = locais.find((e) => e.uf === k);
            return estado ? (
              <g
                key={k}
                role="button"
                aria-label={estado.nome}
                tabIndex={0}
                className="group cursor-pointer"
                onClick={() => escolher(k)}
                onKeyDown={(e) => {
                  if ([" ", "Enter"].includes(e.key)) {
                    e.preventDefault();
                    escolher(k);
                  }
                }}
              >
                <EstadoDestacado
                  uf={k}
                  destaque={atual === k}
                  tamanhoDaSigla={k === "PE" ? 16 : 12}
                />
              </g>
            ) : (
              <path
                key={k}
                d={estadosNoMapa[k].contorno}
                className="fill-surface-muted stroke-border"
              />
            );
          },
        )}
      </Mapa>
      {locais.map((e) => (
        <button
          key={e.uf}
          aria-pressed={e.uf === atual}
          onClick={() => escolher(e.uf)}
          className="flex w-full cursor-pointer items-center gap-3 border-t border-border px-4 py-4 text-sm font-semibold hover:bg-surface-muted aria-pressed:bg-accent-soft"
        >
          {e.nome}
          <span className="ml-auto rounded-md bg-surface-muted px-2 py-1 text-xs">
            {e.uf ? lista.filter((d) => d.uf === e.uf).length : lista.length}
          </span>
          <IconChevronRight size={16} />
        </button>
      ))}
    </div>
  );
  return (
    <PageContainer>
      <div>
        <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">
          Endereços
        </h1>
        <p className="mt-2 text-sm text-secondary">
          Consulte os endereços das unidades da CIFRA.
        </p>
      </div>
      <Input
        type="search"
        value={q}
        onChange={(e) => setQ(e.target.value)}
        placeholder="Buscar unidade, cidade, rua ou CEP"
        aria-label="Buscar endereços em todo o Brasil"
      />
      <div className="grid items-start gap-6 lg:grid-cols-[33%_1fr]">
        <div className="hidden lg:block">{regiao}</div>
        <div className="min-w-0 space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="outline"
              className="lg:hidden!"
              onClick={() => setPainel("estados")}
            >
              <IconMap2 size={18} />
              {q.trim() ? "Brasil" : titulo}
              <IconChevronDown size={15} />
            </Button>
            <h2 className="hidden text-lg font-semibold lg:block">{titulo}</h2>
            <span
              role="status"
              className="rounded-lg bg-surface-muted px-2 py-1 text-xs"
            >
              {resultados.length}
              <span className="hidden sm:inline">
                {" "}
                {resultados.length === 1 ? "endereço" : "endereços"}
              </span>
            </span>
            <div className="ml-auto flex rounded-xl border border-border bg-surface p-1">
              {[false, true].map((v) => (
                <Button
                  key={String(v)}
                  aria-label={v ? "Lista" : "Cartões"}
                  aria-pressed={compacto === v}
                  variant="ghost"
                  className="min-h-9! rounded-lg! px-3! aria-pressed:bg-accent-soft"
                  onClick={() => {
                    setCompacto(v);
                    try {
                      localStorage.setItem(chave, v ? "lista" : "cartoes");
                    } catch {}
                  }}
                >
                  {v ? <IconList size={18} /> : <IconLayoutGrid size={18} />}
                </Button>
              ))}
            </div>
          </div>
          {!resultados.length ? (
            <p className="rounded-xl border border-border bg-surface p-6">
              {q.trim()
                ? "Nenhum endereço encontrado. Tente outra busca."
                : "Não há endereços publicados."}
            </p>
          ) : (
            <div
              className={
                compacto
                  ? "divide-y divide-border rounded-2xl border border-border bg-surface"
                  : "grid gap-4 sm:grid-cols-2"
              }
            >
              {resultados.map((d) =>
                compacto ? (
                  <div
                    key={d.id}
                    className="flex flex-wrap items-center gap-3 p-4"
                  >
                    <button
                      className="min-w-36 flex-1 cursor-pointer text-left text-sm wrap-anywhere"
                      onClick={() => setPainel(d.id)}
                    >
                      <strong>{d.nome}</strong>
                      <span className="block text-secondary">
                        {d.cidade} · {d.uf}
                      </span>
                      {rua(d)} · {d.bairro}
                    </button>
                    <Acoes compacto d={d} />
                  </div>
                ) : (
                  <Cartao key={d.id} d={d} abrir={() => setPainel(d.id)} />
                ),
              )}
            </div>
          )}
        </div>
      </div>
      <Drawer
        direction={mobile ? "bottom" : "right"}
        open={!!painel}
        onOpenChange={(v) => {
          if (!v) setPainel("");
        }}
      >
        <DrawerContent
          aria-describedby={undefined}
          className="max-lg:top-auto! max-lg:max-h-[90dvh] lg:max-w-md"
        >
          <DrawerHeader>
            <DrawerTitle>
              {selecionado ? "Detalhes da unidade" : "Escolha o estado"}
            </DrawerTitle>
            <DrawerClose aria-label="Fechar" className="cursor-pointer">
              <IconX />
            </DrawerClose>
          </DrawerHeader>
          <DrawerBody>
            {selecionado ? <Detalhes d={selecionado} /> : regiao}
          </DrawerBody>
        </DrawerContent>
      </Drawer>
    </PageContainer>
  );
}
