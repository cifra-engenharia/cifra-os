"use client";

import { fetchWithAccessContext } from "@/modules/auth/incorporacao/fetch-with-access-context";
import { useEffect, useId, useState } from "react";
import { Combobox } from "@/components/ui/combobox";
import { Input } from "@/components/ui/input";
import type { PortalDetalhe } from "../portais.repository";

type Pessoa = Pick<
  NonNullable<PortalDetalhe["responsavel"]>,
  "id" | "email" | "funcionario"
>;
export const RESPONSAVEL_NAO_CONSTA = "nao-consta";

export function PortalResponsavel({
  nome,
  inicial,
  emailInicial,
  leitura,
}: {
  nome: string;
  inicial?: PortalDetalhe["responsavel"];
  emailInicial?: string | null;
  leitura: boolean;
}) {
  const idEmail = useId();
  const [emailAvulso, escolherEmail] = useState(Boolean(emailInicial));
  const [emailDigitado, definirEmail] = useState(emailInicial ?? "");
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
        const r = await fetchWithAccessContext(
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
          defaultValue={emailAvulso ? RESPONSAVEL_NAO_CONSTA : atual?.id}
          ariaLabel="Responsável"
          placeholder="Selecionar responsável"
          options={[
            { value: "", label: "Sem responsável" },
            ...(emailInicial !== undefined
              ? [{ value: RESPONSAVEL_NAO_CONSTA, label: "Não consta" }]
              : []),
            ...opcoes,
          ]}
          onOpenChange={(valor) => {
            abrir(valor);
            if (!valor) buscar("");
          }}
          onSearch={buscar}
          onChange={(id) => {
            escolherEmail(id === RESPONSAVEL_NAO_CONSTA);
            selecionar(
              pessoas.find((p) => p.id === id) ??
                (atual?.id === id ? atual : null),
            );
          }}
        />
      )}
      {emailAvulso &&
        (leitura ? (
          <p>{emailInicial}</p>
        ) : (
          <div className="mt-3 space-y-1.5">
            <label htmlFor={idEmail}>
              E-mail do responsável<span aria-hidden="true"> *</span>
            </label>
            <Input
              id={idEmail}
              name="responsavelEmail"
              type="email"
              required
              maxLength={254}
              value={emailDigitado}
              onChange={(event) => definirEmail(event.target.value)}
            />
          </div>
        ))}
      {atual && (
        <p>
          {atual.funcionario?.nome} {atual.email}
        </p>
      )}
      {atual && inicial?.id === atual.id && inicial.status !== "ATIVO" && (
        <p role="status">
          Responsável inativo. Selecione um substituto ou escolha Sem
          responsável.
        </p>
      )}
      {erro && <p role="alert">Falha ao buscar responsáveis.</p>}
    </div>
  );
}
