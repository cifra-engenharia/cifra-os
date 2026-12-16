"use client";
import { LoadingLabel } from "@/components/ui/loading-indicator";
import { useAccessContext } from "@/modules/auth/incorporacao/incorporacao.client";
import { CONTEXTO_ACESSO } from "@/modules/auth/incorporacao/incorporacao";

import { useId, useRef, useState, useTransition, type FormEvent } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  AUDITORIA_CONFIGURACAO_CHAVES as keys,
  AUDITORIA_PRAZOS,
  type AuditoriaPolicy,
} from "../auditoria-policy";
import {
  updateAuditoriaPolicyAction,
  type AuditoriaPolicyActionState,
} from "../auditoria-policy.actions";
import { configuracoesQueryKeys } from "../configuracoes.queries";
import type { ConfiguracaoPageItem } from "./configuracoes-page-content";

export function AuditoriaPolicyForm({
  items,
}: {
  items: ConfiguracaoPageItem[];
}) {
  const [savedMessage, setSavedMessage] = useState("");
  const snapshotKey = items
    .map((item) => `${item.chave}:${item.versao}`)
    .join("|");
  return (
    <AuditoriaPolicyFields
      key={snapshotKey}
      items={items}
      savedMessage={savedMessage}
      onMessage={setSavedMessage}
    />
  );
}

function AuditoriaPolicyFields({
  items,
  savedMessage,
  onMessage,
}: {
  items: ConfiguracaoPageItem[];
  savedMessage: string;
  onMessage(message: string): void;
}) {
  const accessContext = useAccessContext();
  const id = useId();
  const errorRef = useRef<HTMLParagraphElement>(null);
  const queryClient = useQueryClient();
  const prazoItem = items.find((item) => item.chave === keys.meses)!;
  const alcanceItem = items.find((item) => item.chave === keys.alcance)!;
  const [versions, setVersions] = useState({
    versaoPrazo: prazoItem.versao,
    versaoAlcance: alcanceItem.versao,
  });
  const [prazo, setPrazo] = useState<string>(
    () =>
      AUDITORIA_PRAZOS.find((option) => option.meses === prazoItem.valorAtual)
        ?.valor ?? "PERSONALIZADO",
  );
  const [meses, setMeses] = useState(() =>
    prazo === "PERSONALIZADO" ? String(prazoItem.valorAtual) : "",
  );
  const [alcance, setAlcance] =
    useState<AuditoriaPolicy["alcance"]>("NOVOS_REGISTROS");
  const [confirmada, setConfirmada] = useState(false);
  const [state, setState] = useState<AuditoriaPolicyActionState | null>(null);
  const [validationError, setValidationError] = useState("");
  const [pending, startTransition] = useTransition();
  const editable = prazoItem.editavel && alcanceItem.editavel;

  function changed() {
    onMessage("");
    setConfirmada(false);
    setState(null);
    setValidationError("");
  }
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editable || pending) return;
    if (alcance === "RETROATIVO" && !confirmada) {
      setValidationError("Confirme o alcance retroativo antes de salvar.");
      requestAnimationFrame(() => errorRef.current?.focus());
      return;
    }
    startTransition(async () => {
      try {
        const result = await updateAuditoriaPolicyAction({
          ...(accessContext ? { [CONTEXTO_ACESSO]: accessContext } : {}),
          prazo,
          meses: Number(meses),
          alcance,
          confirmada,
          ...versions,
        });
        setState(result);
        if (result.status === "SUCESSO") {
          onMessage(result.mensagem);
          setVersions({
            versaoPrazo: result.policy.versaoPrazo,
            versaoAlcance: result.policy.versaoAlcance,
          });
          setAlcance("NOVOS_REGISTROS");
          setConfirmada(false);
          await queryClient.invalidateQueries({
            queryKey: configuracoesQueryKeys.all,
          });
        } else requestAnimationFrame(() => errorRef.current?.focus());
      } catch {
        setValidationError(
          "Não foi possível confirmar o salvamento. Recarregue os dados antes de tentar novamente.",
        );
        requestAnimationFrame(() => errorRef.current?.focus());
      }
    });
  }

  return (
    <section className="min-w-0 rounded-2xl border border-border bg-surface p-5 sm:p-7">
      <h2 id={`${id}-title`} className="text-2xl font-semibold text-foreground">
        Auditoria
      </h2>
      <p id={`${id}-help`} className="mt-2 text-sm leading-6 text-secondary">
        Defina o prazo e o alcance da política de retenção. A expiração é
        calculada na leitura dos registros administrativos. Os registros
        históricos permanecem preservados e disponíveis.
      </p>
      <form
        aria-labelledby={`${id}-title`}
        aria-describedby={`${id}-help`}
        onSubmit={submit}
        className="mt-6 grid max-w-xl gap-5"
      >
        <div>
          <label
            htmlFor={`${id}-prazo`}
            className="mb-2 block text-sm font-medium"
          >
            Prazo de retenção
          </label>
          <Select
            name="prazo"
            value={prazo}
            disabled={!editable || pending}
            onValueChange={(value) => {
              setPrazo(value);
              changed();
            }}
          >
            <SelectTrigger id={`${id}-prazo`} className="min-h-12 text-base">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {AUDITORIA_PRAZOS.map((option) => (
                <SelectItem key={option.valor} value={option.valor}>
                  {option.rotulo}
                </SelectItem>
              ))}
              <SelectItem value="PERSONALIZADO">Personalizado</SelectItem>
            </SelectContent>
          </Select>
        </div>
        {prazo === "PERSONALIZADO" ? (
          <div>
            <label
              htmlFor={`${id}-meses`}
              className="mb-2 block text-sm font-medium"
            >
              Período em meses
            </label>
            <Input
              id={`${id}-meses`}
              name="meses"
              type="number"
              min={1}
              max={120}
              step={1}
              required
              value={meses}
              onChange={(event) => {
                setMeses(event.target.value);
                changed();
              }}
              disabled={!editable || pending}
              aria-describedby={`${id}-limites`}
            />
            <p id={`${id}-limites`} className="mt-2 text-sm text-muted">
              Informe de 1 a 120 meses inteiros.
            </p>
          </div>
        ) : null}
        <div>
          <label
            htmlFor={`${id}-alcance`}
            className="mb-2 block text-sm font-medium"
          >
            Alcance desta alteração
          </label>
          <Select
            name="alcance"
            value={alcance}
            disabled={!editable || pending}
            onValueChange={(value) => {
              setAlcance(value as AuditoriaPolicy["alcance"]);
              changed();
            }}
          >
            <SelectTrigger id={`${id}-alcance`} className="min-h-12 text-base">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="NOVOS_REGISTROS">Novos registros</SelectItem>
              <SelectItem value="RETROATIVO">Retroativo</SelectItem>
            </SelectContent>
          </Select>
          <p className="mt-2 text-sm text-muted">
            Cada edição começa com novos registros. Último alcance salvo:{" "}
            {state?.status === "SUCESSO"
              ? state.policy.alcance === "RETROATIVO"
                ? "Retroativo"
                : "Novos registros"
              : alcanceItem.valorAtual === "RETROATIVO"
                ? "Retroativo"
                : "Novos registros"}
            .
          </p>
        </div>
        {alcance === "RETROATIVO" ? (
          <div className="flex min-h-12 items-center gap-3">
            <Checkbox
              id={`${id}-confirmacao`}
              name="confirmacao"
              checked={confirmada}
              onCheckedChange={(checked) => {
                setConfirmada(checked);
                setValidationError("");
              }}
              disabled={!editable || pending}
            />
            <label
              htmlFor={`${id}-confirmacao`}
              className="cursor-pointer text-sm"
            >
              Confirmo que esta política deve alcançar também os registros
              anteriores quando a aplicação estiver disponível.
            </label>
          </div>
        ) : null}
        {!editable ? (
          <p className="text-sm text-muted">
            Você não possui permissão para alterar esta política.
          </p>
        ) : null}
        {validationError || state?.status === "ERRO" ? (
          <p
            ref={errorRef}
            tabIndex={-1}
            role="alert"
            className="text-sm text-danger-foreground"
          >
            {validationError ||
              (state?.status === "ERRO"
                ? `${state.mensagem} Código: ${state.correlationId}`
                : "")}
          </p>
        ) : null}
        {savedMessage ? (
          <p role="status" className="text-sm text-foreground">
            {savedMessage}
          </p>
        ) : null}
        <Button type="submit" disabled={!editable || pending}>
          {pending ? <LoadingLabel>Salvando…</LoadingLabel> : "Salvar política"}
        </Button>
      </form>
    </section>
  );
}
