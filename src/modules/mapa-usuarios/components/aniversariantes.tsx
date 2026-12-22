"use client";

import { useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  IconCake,
  IconArrowRight,
  IconChevronLeft,
  IconChevronRight,
  IconSearch,
  IconX,
  IconConfetti,
} from "@tabler/icons-react";
import {
  Drawer,
  DrawerBody,
  DrawerClose,
  DrawerContent,
  DrawerDescription,
  DrawerHeader,
  DrawerTitle,
} from "@/components/ui/drawer";
import {
  Select,
  SelectTrigger,
  SelectContent,
  SelectItem,
  SelectValue,
} from "@/components/ui/select";
import { GrupoAvatares, UsuarioAvatar } from "@/components/ui/usuario-avatar";
import { Input } from "@/components/ui/input";
import { LoadingIndicator } from "@/components/ui/loading-indicator";
import { useAccessContext } from "@/modules/auth/incorporacao/incorporacao.client";
import { gruposDoMes, type Aniversariante } from "../calendario";
import { aniversariantesQueryOptions } from "../mapa-usuarios.queries";

const limiteResumo = 3;
const meses = [
  "Janeiro",
  "Fevereiro",
  "Março",
  "Abril",
  "Maio",
  "Junho",
  "Julho",
  "Agosto",
  "Setembro",
  "Outubro",
  "Novembro",
  "Dezembro",
];
const botao =
  "inline-flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-xl border border-border text-secondary hover:bg-accent-soft focus-visible:ring-2 focus-visible:ring-focus";
const link =
  "cursor-pointer rounded-lg px-2 py-1 text-sm font-semibold text-accent-foreground hover:bg-accent-soft focus-visible:ring-2 focus-visible:ring-focus";

function normalizar(valor: string) {
  return valor.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().trim();
}

function Pessoas({
  lista,
  hoje = false,
  titulo,
}: {
  lista: Aniversariante[];
  hoje?: boolean;
  titulo?: string;
}) {
  if (!lista.length) return null;
  return (
    <div
      className={
        hoje ? "rounded-xl bg-accent-soft px-3 py-2" : titulo ? "px-3" : ""
      }
    >
      {hoje ? (
        <h3 className="flex items-center justify-between font-bold text-accent-foreground">
          Parabéns!
          <IconConfetti size={20} aria-hidden />
        </h3>
      ) : titulo ? (
        <h3 className="mb-1 mt-4 text-xs font-semibold uppercase tracking-wide text-secondary">
          {titulo}
        </h3>
      ) : null}
      <ul className={hoje ? "" : "divide-y divide-border"}>
        {lista.map(({ nome, dia, mes, fotoId }, i) => (
          <li
            key={fotoId ?? nome + dia + i}
            className="flex min-h-14 items-center gap-2 py-2 text-sm sm:gap-3"
          >
            <UsuarioAvatar
              nome={nome}
              fotoId={fotoId}
              size="sm"
              className={hoje ? "bg-accent! text-accent-contrast!" : ""}
            />
            <span className="min-w-0 flex-1 truncate font-medium" title={nome}>
              {nome}
            </span>
            {hoje ? (
              <span className="rounded-full bg-accent px-2.5 py-0.5 text-xs font-semibold text-accent-contrast">
                Hoje
              </span>
            ) : (
              <span className="tabular-nums text-secondary">
                {String(dia).padStart(2, "0")}/{String(mes).padStart(2, "0")}
              </span>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}

export function Aniversariantes({
  dia,
  mesAtual,
}: {
  dia: number;
  mesAtual: number;
}) {
  const [escolha, setEscolha] = useState<number | null>(null);
  const [aberto, setAberto] = useState(false);
  const [busca, setBusca] = useState("");
  const verTodos = useRef<HTMLButtonElement>(null);
  const mes = escolha ?? mesAtual;
  const atual = mes === mesAtual;
  const contexto = useAccessContext();
  const consulta = useQuery(aniversariantesQueryOptions(mes, contexto));
  const pessoas = consulta.data ?? [];
  const grupos = gruposDoMes(pessoas, atual ? dia : null);
  const termo = normalizar(busca);
  const filtrados = termo
    ? gruposDoMes(
        pessoas.filter((p) => normalizar(p.nome).includes(termo)),
        atual ? dia : null,
      )
    : grupos;

  function selecionar(valor: number) {
    setEscolha(valor === mesAtual ? null : valor);
    setBusca("");
  }

  const titulo = (
    <span className="flex items-center gap-2 text-lg font-bold tracking-tight">
      <IconCake className="text-accent-foreground" aria-hidden size={24} />
      Aniversariantes
      {consulta.isSuccess && (
        <span className="rounded-full bg-accent-soft px-2.5 text-sm text-accent-foreground">
          {pessoas.length}
        </span>
      )}
    </span>
  );

  const seletor = (
    <div className="space-y-1">
      <div className="flex items-center gap-2">
        <button
          type="button"
          className={botao}
          aria-label="Mês anterior"
          onClick={() => selecionar(mes === 1 ? 12 : mes - 1)}
        >
          <IconChevronLeft size={18} />
        </button>
        <Select
          value={String(mes)}
          onValueChange={(v) => selecionar(Number(v))}
        >
          <SelectTrigger
            aria-label="Mês dos aniversários"
            className="min-w-0 font-semibold"
          >
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {meses.map((nome, i) => (
              <SelectItem key={nome} value={String(i + 1)}>
                {nome}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <button
          type="button"
          className={botao}
          aria-label="Próximo mês"
          onClick={() => selecionar(mes === 12 ? 1 : mes + 1)}
        >
          <IconChevronRight size={18} />
        </button>
      </div>
      {!atual && (
        <button
          type="button"
          className={link}
          onClick={() => selecionar(mesAtual)}
        >
          Voltar ao mês atual
        </button>
      )}
    </div>
  );

  const aviso = consulta.isPending ? (
    <LoadingIndicator label="Carregando aniversariantes" className="py-8" />
  ) : consulta.isError ? (
    <div role="alert" className="space-y-2 py-6 text-center text-sm">
      <p>Não foi possível carregar os aniversariantes.</p>
      <button
        type="button"
        className={link}
        onClick={() => void consulta.refetch()}
      >
        Recarregar aniversariantes
      </button>
    </div>
  ) : !pessoas.length ? (
    <p role="status" className="py-8 text-center text-sm text-muted">
      Nenhum aniversariante em {meses[mes - 1].toLowerCase()}.
    </p>
  ) : null;
  const restantes = [...grupos.proximos, ...grupos.passados].slice(
    0,
    Math.max(0, limiteResumo - grupos.hoje.length),
  );

  return (
    <GrupoAvatares key={contexto}>
      <section
        aria-label="Aniversariantes"
        className="flex min-w-0 flex-col gap-3 [&_li]:min-h-15 rounded-2xl border border-border bg-surface p-3 shadow-xs sm:p-4"
      >
        <h2>{titulo}</h2>
        {seletor}
        <div className="flex-1" aria-live="polite">
          {aviso ?? (
            <>
              <Pessoas lista={grupos.hoje.slice(0, limiteResumo)} hoje />
              {grupos.hoje.length > limiteResumo && (
                <p className="px-3 pt-1 text-sm text-secondary">
                  +{grupos.hoje.length - limiteResumo} hoje
                </p>
              )}
              <Pessoas lista={restantes} />
            </>
          )}
        </div>
        <div className="border-t border-border pt-2 text-center">
          <button
            ref={verTodos}
            type="button"
            className={link + " inline-flex items-center gap-2"}
            onClick={() => setAberto(true)}
          >
            Ver todos <IconArrowRight aria-hidden size={18} />
          </button>
        </div>
      </section>
      <Drawer
        open={aberto}
        onOpenChange={(v) => {
          setAberto(v);
          if (!v) setBusca("");
        }}
      >
        <DrawerContent
          className="sm:max-w-md motion-safe:data-[state=open]:[animation-duration:180ms]! motion-reduce:[animation-duration:1ms]!"
          onCloseAutoFocus={(e) => {
            e.preventDefault();
            verTodos.current?.focus({ preventScroll: true });
          }}
        >
          <DrawerHeader>
            <DrawerTitle>{titulo}</DrawerTitle>
            <DrawerDescription className="sr-only">
              Consulte os aniversariantes por mês e nome.
            </DrawerDescription>
            <DrawerClose className={botao} aria-label="Fechar aniversariantes">
              <IconX size={20} />
            </DrawerClose>
          </DrawerHeader>
          <div className="space-y-3 px-5 pt-4 sm:px-7">
            {seletor}
            <div className="relative">
              <IconSearch
                aria-hidden="true"
                size={18}
                className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-muted"
              />
              <Input
                type="search"
                aria-label="Buscar aniversariante por nome"
                placeholder="Buscar por nome"
                className="pl-10"
                value={busca}
                onChange={(e) => setBusca(e.target.value)}
              />
            </div>
          </div>
          <DrawerBody key={mes} data-vaul-no-drag>
            {aviso ??
              (filtrados.hoje.length +
                filtrados.proximos.length +
                filtrados.passados.length ===
              0 ? (
                <p role="status" className="text-sm text-muted">
                  Nenhum nome encontrado.
                </p>
              ) : (
                <>
                  <Pessoas lista={filtrados.hoje} hoje />
                  <Pessoas
                    lista={filtrados.proximos}
                    titulo={atual ? "Próximos" : undefined}
                  />
                  <Pessoas lista={filtrados.passados} titulo="Já celebrados" />
                </>
              ))}
          </DrawerBody>
        </DrawerContent>
      </Drawer>
    </GrupoAvatares>
  );
}
