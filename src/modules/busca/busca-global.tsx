"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { IconLoader2, IconSearch, IconX } from "@tabler/icons-react";
import {
  Command,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  accessContextSyncKey,
  fetchWithAccessContext,
} from "@/modules/auth/incorporacao/fetch-with-access-context";
import { PortalImagem } from "@/modules/gti/components/portal-imagem";
import {
  BUSCA_LIMITE,
  BUSCA_MAX,
  BUSCA_MIN,
  type ResultadoBusca,
  type ResultadosBusca,
} from "./busca";

type EstadoBusca = ResultadosBusca | "erro" | null;

function Resultados({
  termo,
  paginas,
  abrir,
}: {
  termo: string;
  paginas: ResultadoBusca[];
  abrir: (href: string) => void;
}) {
  const [estado, setEstado] = useState<EstadoBusca>(null);

  useEffect(() => {
    if (termo.length < BUSCA_MIN) return;
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      try {
        const response = await fetchWithAccessContext("/api/busca", {
          method: "POST",
          cache: "no-store",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ termo }),
          signal: controller.signal,
        });
        if (!response.ok) throw new Error("Busca indisponível");
        const resultados: ResultadosBusca = await response.json();
        if (!controller.signal.aborted) setEstado(resultados);
      } catch {
        if (!controller.signal.aborted) setEstado("erro");
      }
    }, 250);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [termo]);

  const consulta = termo.toLocaleLowerCase("pt-BR");
  const atalhos =
    termo.length < BUSCA_MIN
      ? []
      : paginas
          .filter(({ titulo, contexto }) =>
            [titulo, contexto]
              .filter(Boolean)
              .join(" ")
              .toLocaleLowerCase("pt-BR")
              .includes(consulta),
          )
          .slice(0, BUSCA_LIMITE);
  const dados = estado === "erro" ? null : estado;
  const grupos = [
    { titulo: "Páginas", resultados: atalhos },
    { titulo: "Portais", resultados: dados?.portais ?? [] },
    { titulo: "Contratos", resultados: dados?.contratos ?? [] },
  ];
  const total = grupos.reduce(
    (soma, grupo) => soma + grupo.resultados.length,
    0,
  );

  let status = total === 0 ? "Nenhum resultado encontrado." : "";
  if (termo.length < BUSCA_MIN) status = "Digite pelo menos 2 caracteres.";
  else if (estado === "erro")
    status = "Não foi possível consultar os registros.";
  const carregando = termo.length >= BUSCA_MIN && estado === null;

  return (
    <>
      {carregando ? (
        <div
          role="status"
          className="grid min-h-16 place-items-center text-muted"
        >
          <IconLoader2
            aria-hidden="true"
            size={20}
            className="motion-safe:animate-spin"
          />
          <span className="sr-only">Buscando…</span>
        </div>
      ) : status ? (
        <p role="status" className="px-3 py-3 text-sm text-muted">
          {status}
        </p>
      ) : null}
      {grupos
        .filter(({ resultados }) => resultados.length > 0)
        .map(({ titulo, resultados }) => (
          <CommandGroup key={titulo} heading={titulo}>
            {resultados.map((resultado) => (
              <CommandItem
                key={resultado.href}
                value={resultado.href}
                onSelect={() => abrir(resultado.href)}
              >
                {resultado.miniatura && (
                  <PortalImagem
                    endereco={resultado.miniatura.endereco}
                    tipo={resultado.miniatura.tipo}
                    variante="miniatura"
                  />
                )}
                <span className="min-w-0 break-words">
                  <span className="block font-medium">{resultado.titulo}</span>
                  {resultado.contexto && (
                    <span className="block text-xs opacity-80">
                      {resultado.contexto}
                    </span>
                  )}
                </span>
              </CommandItem>
            ))}
          </CommandGroup>
        ))}
    </>
  );
}

function CampoBusca({
  paginas,
  fechar,
  campo,
}: {
  paginas: ResultadoBusca[];
  fechar: () => void;
  campo: React.RefObject<HTMLInputElement | null>;
}) {
  const [termo, setTermo] = useState("");
  const router = useRouter();
  const consulta = termo.trim();

  function abrir(href: string) {
    fechar();
    router.push(href);
  }

  return (
    <Command label="Busca no sistema" shouldFilter={false} loop>
      <CommandInput
        ref={campo}
        maxLength={BUSCA_MAX}
        value={termo}
        onValueChange={setTermo}
        placeholder="Digite o que procura"
      />
      <CommandList label="Resultados da busca">
        <Resultados
          key={consulta}
          termo={consulta}
          paginas={paginas}
          abrir={abrir}
        />
      </CommandList>
    </Command>
  );
}

export function BuscaGlobal({ paginas }: { paginas: ResultadoBusca[] }) {
  const [open, setOpen] = useState(false);
  const campo = useRef<HTMLInputElement>(null);
  const gatilho = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (
        event.defaultPrevented ||
        event.isComposing ||
        event.altKey ||
        event.shiftKey ||
        (!event.ctrlKey && !event.metaKey) ||
        event.key.toLowerCase() !== "k"
      ) {
        return;
      }

      event.preventDefault();
      setOpen(true);
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  useEffect(() => {
    if (!open) return;
    const onStorage = (event: StorageEvent) => {
      if (event.key === accessContextSyncKey) setOpen(false);
    };
    const onVisibility = () => {
      if (document.hidden) setOpen(false);
    };
    window.addEventListener("storage", onStorage);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      window.removeEventListener("storage", onStorage);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [open]);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger
        ref={gatilho}
        aria-label="Buscar no sistema"
        aria-keyshortcuts="Control+K Meta+K"
        className="flex size-9 shrink-0 cursor-pointer items-center justify-center gap-2 rounded-lg border border-border bg-surface-muted text-sm text-secondary hover:bg-accent-soft hover:text-accent-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus sm:w-60 sm:justify-start sm:px-2.5"
      >
        <IconSearch aria-hidden="true" size={17} stroke={1.8} />
        <span className="hidden sm:inline">Buscar no sistema</span>
        <kbd
          aria-hidden="true"
          className="ml-auto hidden whitespace-nowrap rounded border border-border bg-surface px-1.5 py-0.5 font-sans text-xs leading-none font-medium text-secondary sm:inline"
        >
          Ctrl+K
        </kbd>
      </DialogTrigger>
      <DialogContent
        initialFocus={campo}
        finalFocus={gatilho}
        className="max-w-lg"
      >
        <DialogHeader className="items-center px-3 py-2 sm:px-3">
          <DialogTitle className="text-base">Buscar no sistema</DialogTitle>
          <DialogClose
            aria-label="Fechar busca"
            className="grid size-9 cursor-pointer place-items-center rounded-lg text-secondary hover:bg-accent-soft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
          >
            <IconX aria-hidden="true" size={18} />
          </DialogClose>
        </DialogHeader>
        {open && (
          <CampoBusca
            paginas={paginas}
            fechar={() => setOpen(false)}
            campo={campo}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}
