"use client";

import {
  useActionState,
  useEffect,
  useId,
  useRef,
  useState,
  useTransition,
} from "react";
import { useFormStatus } from "react-dom";

import {
  IconAdjustmentsHorizontal,
  IconAlertTriangle,
  IconArrowDown,
  IconArrowUp,
  IconCheck,
  IconEdit,
  IconInfoCircle,
  IconPlus,
  IconPower,
  IconX,
} from "@tabler/icons-react";
import { Tooltip } from "@base-ui/react/tooltip";
import { useQuery, useQueryClient } from "@tanstack/react-query";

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
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { toast } from "@/components/ui/toast";

import { INITIAL_VIGENCIA_ACTION_STATE } from "../vigencia.action-state";
import type { VigenciaActionState } from "../vigencia.action-state";
import {
  createFaixaVigenciaAction,
  inactivateFaixaVigenciaAction,
  reorderFaixasVigenciaAction,
  updateFaixaVigenciaAction,
} from "../vigencia.actions";
import {
  type FaixaVigenciaItem,
  vigenciaQueryKeys,
  vigenciaQueryOptions,
} from "../vigencia.queries";

const STATUS_LABELS: Record<FaixaVigenciaItem["statusVigencia"], string> = {
  NAO_INICIADO: "Não iniciado",
  REGULAR: "Regular",
  A_VENCER: "A vencer",
  VENCIDO: "Vencido",
};

const SEMAFORO_STYLES: Record<
  FaixaVigenciaItem["semaforo"],
  { label: string; badge: string; dot: string }
> = {
  VERDE: {
    label: "Verde",
    badge: "bg-success-soft text-success-foreground",
    dot: "bg-success",
  },
  AMARELO: {
    label: "Amarelo",
    badge: "bg-accent-soft text-accent-foreground",
    dot: "bg-accent",
  },
  LARANJA: {
    label: "Laranja",
    badge: "bg-warning-soft text-warning-foreground",
    dot: "bg-warning",
  },
  VERMELHO: {
    label: "Vermelho",
    badge: "bg-danger-soft text-danger-foreground",
    dot: "bg-danger",
  },
};

type EditorState =
  { mode: "create" } | { mode: "edit"; faixa: FaixaVigenciaItem } | null;

type VigenciaAction = (
  previous: VigenciaActionState,
  formData: FormData,
) => Promise<VigenciaActionState>;

export function VigenciaDrawer() {
  const [open, setOpen] = useState(false);

  return (
    <Drawer open={open} onOpenChange={setOpen} direction="right">
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-xl border border-border-strong bg-surface px-4 text-sm font-semibold text-secondary hover:bg-surface-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
      >
        <IconAdjustmentsHorizontal aria-hidden="true" size={18} />
        Configuração de vigência
      </button>

      <DrawerContent className="max-w-2xl">
        <DrawerHeader>
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-accent-foreground">
              Licitações
            </p>
            <DrawerTitle className="mt-1">Configuração de vigência</DrawerTitle>
            <DrawerDescription className="mt-1">
              Consulte e mantenha as faixas globais usadas pelos Contratos.
            </DrawerDescription>
          </div>
          <DrawerClose
            aria-label="Fechar"
            className="grid size-10 cursor-pointer place-items-center rounded-xl text-muted hover:bg-surface-strong focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
          >
            <IconX aria-hidden="true" size={20} />
          </DrawerClose>
        </DrawerHeader>
        <DrawerBody>{open ? <VigenciaDrawerContent /> : null}</DrawerBody>
      </DrawerContent>
    </Drawer>
  );
}

function VigenciaDrawerContent() {
  const query = useQuery(vigenciaQueryOptions());
  const queryClient = useQueryClient();
  const [editor, setEditor] = useState<EditorState>(null);
  const [mutationPending, startMutation] = useTransition();

  if (query.isPending) return <VigenciaLoading />;
  if (query.isError) {
    return (
      <div
        role="alert"
        className="rounded-xl border border-danger/35 bg-danger-soft p-4 text-sm text-danger-foreground"
      >
        <p className="font-semibold">Não foi possível carregar as faixas</p>
        <p className="mt-1">{query.error.message}</p>
        <button
          type="button"
          onClick={() => void query.refetch()}
          className="mt-4 h-9 cursor-pointer rounded-lg bg-danger px-3 font-semibold text-danger-contrast hover:bg-danger-hover"
        >
          Tentar novamente
        </button>
      </div>
    );
  }

  const active = query.data.faixas.filter((faixa) => faixa.ativo);
  const inactive = query.data.faixas.filter((faixa) => !faixa.ativo);

  const runMutation = (action: VigenciaAction, formData: FormData) => {
    startMutation(async () => {
      const state = await action(INITIAL_VIGENCIA_ACTION_STATE, formData);
      if (state.status === "ERRO") {
        toast.error(state.mensagem);
        return;
      }
      if (state.status !== "SUCESSO") return;
      await queryClient.invalidateQueries({ queryKey: vigenciaQueryKeys.all });
      toast.success(state.mensagem);
    });
  };

  const moveFaixa = (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= active.length) return;
    const reordered = [...active];
    [reordered[index], reordered[target]] = [
      reordered[target]!,
      reordered[index]!,
    ];
    const formData = new FormData();
    formData.set(
      "faixas",
      JSON.stringify(reordered.map(({ id, versao }) => ({ id, versao }))),
    );
    runMutation(reorderFaixasVigenciaAction, formData);
  };

  return (
    <div className="space-y-6">
      <div className="flex items-start gap-3 rounded-xl border border-info/35 bg-info-soft p-4 text-sm text-info-foreground">
        <IconInfoCircle
          aria-hidden="true"
          size={20}
          className="mt-0.5 shrink-0"
        />
        <p>
          Alterações nestas faixas afetam a classificação de vigência dos
          contratos.
        </p>
      </div>

      <ConfigurationState
        status={query.data.configuracao.status}
        problemas={query.data.configuracao.problemas}
      />

      {query.data.canEdit ? (
        <div className="flex items-center justify-between gap-3">
          <p className="text-sm text-muted">
            As novas faixas entram no final da ordem ativa.
          </p>
          <button
            type="button"
            onClick={() => setEditor({ mode: "create" })}
            disabled={editor?.mode === "create"}
            className="inline-flex h-10 shrink-0 cursor-pointer items-center gap-2 rounded-xl bg-accent px-4 text-sm font-bold text-accent-contrast hover:bg-accent-hover disabled:cursor-default disabled:opacity-60"
          >
            <IconPlus aria-hidden="true" size={18} />
            Nova faixa
          </button>
        </div>
      ) : null}

      {editor ? (
        <FaixaForm
          faixa={editor.mode === "edit" ? editor.faixa : null}
          onCancel={() => setEditor(null)}
          onSuccess={async () => {
            await queryClient.invalidateQueries({
              queryKey: vigenciaQueryKeys.all,
            });
            setEditor(null);
          }}
        />
      ) : null}

      {active.length > 0 ? (
        <FaixasSection
          title="Faixas ativas"
          faixas={active}
          canEdit={query.data.canEdit}
          mutationPending={mutationPending}
          onEdit={(faixa) => setEditor({ mode: "edit", faixa })}
          onMove={moveFaixa}
          onInactivate={(faixa) => {
            const formData = new FormData();
            formData.set("id", faixa.id);
            formData.set("versao", String(faixa.versao));
            runMutation(inactivateFaixaVigenciaAction, formData);
          }}
        />
      ) : null}

      {inactive.length > 0 ? (
        <FaixasSection
          title="Faixas inativas"
          faixas={inactive}
          canEdit={false}
          mutationPending={false}
        />
      ) : null}
    </div>
  );
}

function ConfigurationState({
  status,
  problemas,
}: {
  status: "VAZIA" | "INVALIDA" | "VALIDA";
  problemas: string[];
}) {
  if (status === "VAZIA") {
    return (
      <div className="flex items-start gap-3 rounded-xl border border-accent-border bg-accent-soft p-4 text-accent-foreground">
        <IconAlertTriangle
          aria-hidden="true"
          size={22}
          className="mt-0.5 shrink-0"
        />
        <div>
          <h2 className="font-semibold">Configuração necessária</h2>
          <p className="mt-1 text-sm">
            Nenhuma faixa ativa foi configurada. A criação de Contratos
            permanece indisponível.
          </p>
        </div>
      </div>
    );
  }

  if (status === "INVALIDA") {
    return (
      <div
        role="alert"
        className="flex items-start gap-3 rounded-xl border border-danger/35 bg-danger-soft p-4 text-danger-foreground"
      >
        <IconAlertTriangle
          aria-hidden="true"
          size={22}
          className="mt-0.5 shrink-0"
        />
        <div>
          <h2 className="font-semibold">Configuração inválida</h2>
          <ul className="mt-1 list-disc space-y-1 pl-4 text-sm">
            {problemas.map((problema) => (
              <li key={problema}>{problema}</li>
            ))}
          </ul>
        </div>
      </div>
    );
  }

  return (
    <div className="flex items-center gap-2 text-sm font-semibold text-success-foreground">
      <span className="grid size-6 place-items-center rounded-full bg-success-soft">
        <IconCheck aria-hidden="true" size={15} />
      </span>
      Configuração válida
    </div>
  );
}

function FaixaForm({
  faixa,
  onCancel,
  onSuccess,
}: {
  faixa: FaixaVigenciaItem | null;
  onCancel(): void;
  onSuccess(): Promise<void>;
}) {
  const action = faixa ? updateFaixaVigenciaAction : createFaixaVigenciaAction;
  const [state, formAction] = useActionState(
    action,
    INITIAL_VIGENCIA_ACTION_STATE,
  );

  useEffect(() => {
    if (state.status === "ERRO") {
      toast.error(state.mensagem);
      return;
    }
    if (state.status !== "SUCESSO") return;
    toast.success(state.mensagem);
    void onSuccess();
  }, [onSuccess, state]);

  return (
    <section className="rounded-xl border border-border bg-surface-muted p-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-accent-foreground">
            {faixa ? `Ordem ${faixa.ordem}` : "Configuração"}
          </p>
          <h2 className="mt-1 font-semibold text-foreground">
            {faixa ? "Editar faixa de vigência" : "Nova faixa de vigência"}
          </h2>
        </div>
        <button
          type="button"
          aria-label="Cancelar edição da faixa"
          onClick={onCancel}
          className="grid size-9 cursor-pointer place-items-center rounded-lg text-muted hover:bg-surface-strong"
        >
          <IconX aria-hidden="true" size={18} />
        </button>
      </div>

      <form action={formAction} className="mt-4 grid gap-4 sm:grid-cols-2">
        {faixa ? (
          <>
            <input type="hidden" name="id" value={faixa.id} />
            <input type="hidden" name="versao" value={faixa.versao} />
          </>
        ) : null}
        <div className="flex items-center gap-1.5 text-sm font-semibold text-secondary sm:col-span-2">
          <span>Intervalo da faixa</span>
          <IntervalHelpTooltip />
        </div>
        <NumberField
          name="diasMin"
          label="Dias mínimos"
          defaultValue={faixa?.diasMin}
          required
        />
        <NumberField
          name="diasMax"
          label="Dias máximos"
          defaultValue={faixa?.diasMax ?? undefined}
          placeholder="Sem limite"
        />
        <SelectField
          name="statusVigencia"
          label="Status de vigência"
          defaultValue={faixa?.statusVigencia ?? "A_VENCER"}
          options={[
            { value: "A_VENCER", label: "A vencer" },
            { value: "REGULAR", label: "Regular" },
          ]}
        />
        <SelectField
          name="semaforo"
          label="Semáforo"
          defaultValue={faixa?.semaforo ?? "AMARELO"}
          options={[
            { value: "VERDE", label: "Verde" },
            { value: "AMARELO", label: "Amarelo" },
            { value: "LARANJA", label: "Laranja" },
            { value: "VERMELHO", label: "Vermelho" },
          ]}
        />
        <div className="flex justify-end gap-2 border-t border-border pt-4 sm:col-span-2">
          <button
            type="button"
            onClick={onCancel}
            className="h-10 cursor-pointer rounded-xl px-4 text-sm font-semibold text-secondary hover:bg-surface-strong"
          >
            Cancelar
          </button>
          <SubmitButton label={faixa ? "Salvar alterações" : "Criar faixa"} />
        </div>
      </form>
    </section>
  );
}

function IntervalHelpTooltip() {
  const portalContainerRef = useRef<HTMLSpanElement>(null);
  const tooltipId = useId();
  const [open, setOpen] = useState(false);

  return (
    <span ref={portalContainerRef} className="inline-grid">
      <Tooltip.Provider delay={250}>
        <Tooltip.Root open={open} onOpenChange={setOpen}>
          <Tooltip.Trigger
            type="button"
            delay={0}
            aria-label="Como configurar os intervalos"
            aria-describedby={open ? tooltipId : undefined}
            onPointerEnter={() => setOpen(true)}
            onPointerLeave={() => setOpen(false)}
            onFocus={() => setOpen(true)}
            onBlur={() => setOpen(false)}
            className="grid size-6 cursor-help place-items-center rounded-md text-muted hover:bg-surface-strong hover:text-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
          >
            <IconInfoCircle aria-hidden="true" size={17} />
          </Tooltip.Trigger>
          <Tooltip.Portal container={portalContainerRef}>
            <Tooltip.Positioner side="top" sideOffset={8} className="z-[120]">
              <Tooltip.Popup
                id={tooltipId}
                role="tooltip"
                className="max-w-80 rounded-xl bg-inverse px-3 py-2.5 text-xs leading-5 text-inverse-foreground shadow-xl shadow-slate-950/20 transition-[transform,opacity] duration-150 ease-out data-ending-style:scale-95 data-ending-style:opacity-0 data-starting-style:scale-95 data-starting-style:opacity-0"
              >
                As faixas precisam cobrir todos os dias sem lacunas. Exemplo:
                0–15, 16–30, 31–60 e 61 ou mais. A primeira começa em 0 e a
                última fica sem limite máximo.
              </Tooltip.Popup>
            </Tooltip.Positioner>
          </Tooltip.Portal>
        </Tooltip.Root>
      </Tooltip.Provider>
    </span>
  );
}

function FaixasSection({
  title,
  faixas,
  canEdit,
  mutationPending,
  onEdit,
  onMove,
  onInactivate,
}: {
  title: string;
  faixas: FaixaVigenciaItem[];
  canEdit: boolean;
  mutationPending: boolean;
  onEdit?(faixa: FaixaVigenciaItem): void;
  onMove?(index: number, direction: -1 | 1): void;
  onInactivate?(faixa: FaixaVigenciaItem): void;
}) {
  return (
    <section>
      <div className="mb-3 flex items-center justify-between gap-3">
        <h2 className="text-sm font-semibold text-foreground">{title}</h2>
        <span className="text-xs text-muted">
          {faixas.length} {faixas.length === 1 ? "faixa" : "faixas"}
        </span>
      </div>
      <ol className="divide-y divide-border overflow-hidden rounded-xl border border-border">
        {faixas.map((faixa, index) => (
          <FaixaItem
            key={faixa.id}
            faixa={faixa}
            index={index}
            count={faixas.length}
            canEdit={canEdit}
            mutationPending={mutationPending}
            onEdit={onEdit}
            onMove={onMove}
            onInactivate={onInactivate}
          />
        ))}
      </ol>
    </section>
  );
}

function FaixaItem({
  faixa,
  index,
  count,
  canEdit,
  mutationPending,
  onEdit,
  onMove,
  onInactivate,
}: {
  faixa: FaixaVigenciaItem;
  index: number;
  count: number;
  canEdit: boolean;
  mutationPending: boolean;
  onEdit?(faixa: FaixaVigenciaItem): void;
  onMove?(index: number, direction: -1 | 1): void;
  onInactivate?(faixa: FaixaVigenciaItem): void;
}) {
  const semaforo = SEMAFORO_STYLES[faixa.semaforo];
  const [confirmingInactivation, setConfirmingInactivation] = useState(false);

  return (
    <li
      className={
        faixa.ativo ? "bg-surface px-4 py-4" : "bg-surface-muted px-4 py-4"
      }
    >
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-muted">
            Ordem {faixa.ordem}
          </p>
          <p className="mt-1 font-semibold text-foreground">
            {STATUS_LABELS[faixa.statusVigencia]}
          </p>
          <p className="mt-1 text-sm text-secondary">
            {formatIntervalo(faixa)}
          </p>
        </div>
        <span
          className={`inline-flex items-center gap-2 rounded-full px-2.5 py-1 text-xs font-semibold ${semaforo.badge}`}
        >
          <span
            aria-hidden="true"
            className={`size-2 rounded-full ${semaforo.dot}`}
          />
          {semaforo.label}
        </span>
      </div>

      {canEdit ? (
        <div className="mt-3 flex flex-wrap items-center gap-1 border-t border-border pt-3">
          <button
            type="button"
            aria-label={`Editar faixa ${faixa.ordem}`}
            onClick={() => onEdit?.(faixa)}
            className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg px-2.5 text-xs font-semibold text-secondary hover:bg-surface-strong"
          >
            <IconEdit aria-hidden="true" size={15} />
            Editar
          </button>
          <button
            type="button"
            aria-label={`Mover faixa ${faixa.ordem} para cima`}
            onClick={() => onMove?.(index, -1)}
            disabled={index === 0 || mutationPending}
            className="grid size-8 cursor-pointer place-items-center rounded-lg text-muted hover:bg-surface-strong disabled:cursor-default disabled:opacity-30"
          >
            <IconArrowUp aria-hidden="true" size={16} />
          </button>
          <button
            type="button"
            aria-label={`Mover faixa ${faixa.ordem} para baixo`}
            onClick={() => onMove?.(index, 1)}
            disabled={index === count - 1 || mutationPending}
            className="grid size-8 cursor-pointer place-items-center rounded-lg text-muted hover:bg-surface-strong disabled:cursor-default disabled:opacity-30"
          >
            <IconArrowDown aria-hidden="true" size={16} />
          </button>
          {confirmingInactivation ? (
            <div className="ml-auto flex items-center gap-1">
              <button
                type="button"
                onClick={() => setConfirmingInactivation(false)}
                className="h-8 cursor-pointer rounded-lg px-2.5 text-xs font-semibold text-muted hover:bg-surface-strong"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => onInactivate?.(faixa)}
                disabled={mutationPending}
                className="h-8 cursor-pointer rounded-lg bg-danger px-2.5 text-xs font-semibold text-danger-contrast hover:bg-danger-hover disabled:cursor-wait disabled:opacity-60"
              >
                Confirmar inativação
              </button>
            </div>
          ) : (
            <button
              type="button"
              aria-label={`Inativar faixa ${faixa.ordem}`}
              onClick={() => setConfirmingInactivation(true)}
              className="ml-auto inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg px-2.5 text-xs font-semibold text-danger-foreground hover:bg-danger-soft"
            >
              <IconPower aria-hidden="true" size={15} />
              Inativar
            </button>
          )}
        </div>
      ) : null}
    </li>
  );
}

function NumberField({
  name,
  label,
  defaultValue,
  placeholder,
  required,
}: {
  name: string;
  label: string;
  defaultValue?: number;
  placeholder?: string;
  required?: boolean;
}) {
  return (
    <label className="grid gap-1.5 text-sm font-semibold text-secondary">
      {label}
      <input
        type="number"
        name={name}
        aria-label={label}
        min={0}
        step={1}
        required={required}
        defaultValue={defaultValue}
        placeholder={placeholder}
        className="h-10 rounded-xl border border-border-strong bg-surface px-3 font-normal text-foreground outline-none focus:border-focus focus:ring-4 focus:ring-focus/25"
      />
    </label>
  );
}

function SelectField({
  name,
  label,
  defaultValue,
  options,
}: {
  name: string;
  label: string;
  defaultValue: string;
  options: Array<{ value: string; label: string }>;
}) {
  return (
    <label className="grid gap-1.5 text-sm font-semibold text-secondary">
      {label}
      <Select name={name} defaultValue={defaultValue}>
        <SelectTrigger aria-label={label} className="bg-surface font-normal">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {options.map((option) => (
            <SelectItem key={option.value} value={option.value}>
              {option.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </label>
  );
}

function SubmitButton({ label }: { label: string }) {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      disabled={pending}
      className="h-10 min-w-32 cursor-pointer rounded-xl bg-accent px-4 text-sm font-bold text-accent-contrast hover:bg-accent-hover disabled:cursor-wait disabled:opacity-60"
    >
      {pending ? "Salvando..." : label}
    </button>
  );
}

function VigenciaLoading() {
  return (
    <div aria-label="Carregando faixas de vigência" className="space-y-4">
      <div className="h-20 animate-pulse rounded-xl bg-surface-strong" />
      <div className="h-28 animate-pulse rounded-xl bg-surface-strong" />
      <div className="h-28 animate-pulse rounded-xl bg-surface-strong" />
    </div>
  );
}

function formatIntervalo(faixa: FaixaVigenciaItem) {
  if (faixa.diasMax === null) return `${faixa.diasMin} dias ou mais`;
  if (faixa.diasMin === faixa.diasMax) return `${faixa.diasMin} dias`;
  return `${faixa.diasMin} a ${faixa.diasMax} dias`;
}
