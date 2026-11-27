"use client";
import { useEffect, useState } from "react";
import { Combobox } from "@/components/ui/combobox";
import type { PortalDetalhe } from "../portais.repository";

type Pessoa = Pick<
  NonNullable<PortalDetalhe["responsavel"]>,
  "id" | "email" | "funcionario"
>;
export function PortalResponsavel({
  nome,
  inicial,
  leitura,
}: {
  nome: string;
  inicial?: PortalDetalhe["responsavel"];
  leitura: boolean;
}) {
  const [aberto, abrir] = useState(false);
  const [termo, buscar] = useState("");
  const [pessoas, listar] = useState<Pessoa[]>([]);
  const [erro, falhar] = useState(false);
  const [atual, selecionar] = useState<Pessoa | null>(inicial ?? null);
  useEffect(() => {
    if (leitura || !aberto) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const r = await fetch(
          "/api/gti/portais/responsaveis?q=" + encodeURIComponent(termo),
          { signal: controller.signal },
        );
        if (!r.ok) throw Error();
        listar(await r.json());
        falhar(false);
      } catch {
        if (!controller.signal.aborted) {
          listar([]);
          falhar(true);
        }
      }
    }, 200);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [termo, leitura, aberto]);
  const opcoes = pessoas.map((p) => ({
    value: p.id,
    label: p.funcionario?.nome ?? p.email,
  }));
  if (
    atual &&
    (atual.id !== inicial?.id || inicial.status === "ATIVO") &&
    !opcoes.some((o) => o.value === atual.id)
  )
    opcoes.push({
      value: atual.id,
      label: atual.funcionario?.nome ?? atual.email,
    });
  return (
    <div>
      <span>Responsável</span>
      {!leitura && (
        <Combobox
          name={nome}
          defaultValue={atual?.id}
          ariaLabel="Responsável"
          placeholder="Selecionar responsável"
          options={[{ value: "", label: "Sem responsável" }, ...opcoes]}
          onOpenChange={(valor) => {
            abrir(valor);
            if (!valor) buscar("");
          }}
          onSearch={buscar}
          onChange={(id) =>
            selecionar(
              pessoas.find((p) => p.id === id) ??
                (atual?.id === id ? atual : null),
            )
          }
        />
      )}
      {atual && (
        <p>
          {atual.funcionario?.nome} {atual.email}
        </p>
      )}
      {atual && inicial?.id === atual.id && inicial.status !== "ATIVO" && (
        <p role="status">Responsável inativo. Selecione um substituto.</p>
      )}
      {erro && <p role="alert">Falha ao buscar responsáveis.</p>}
    </div>
  );
}
