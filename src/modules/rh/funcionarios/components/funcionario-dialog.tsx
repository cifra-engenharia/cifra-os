"use client";

import { LoadingLabel } from "@/components/ui/loading-indicator";
import { fetchWithAccessContext } from "@/modules/auth/incorporacao/fetch-with-access-context";

import { AccessContextField } from "@/modules/auth/incorporacao/incorporacao.client";

import {
  useActionState,
  startTransition,
  useId,
  useCallback,
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
} from "react";
import { createPortal } from "react-dom";

import { Checkbox } from "@/components/ui/checkbox";
import { FuncionarioError } from "../funcionarios.errors";
import {
  IconX,
  IconId,
  IconMapPin,
  IconPhone,
  IconBriefcase,
  IconCheck,
} from "@tabler/icons-react";
import { useQueryClient } from "@tanstack/react-query";

import { Combobox } from "@/components/ui/combobox";
import { DatePicker } from "@/components/ui/date-picker";
import {
  Drawer,
  DRAWER_ANIMATION_DURATION_MS,
  DrawerBody,
  DrawerClose,
  DrawerContent,
  DrawerDescription,
  DrawerHeader,
  DrawerTitle,
} from "@/components/ui/drawer";
import { MaskedInput } from "@/components/ui/masked-input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { toast } from "@/components/ui/toast";

import {
  alterarLotacaoAction,
  createFuncionarioAction,
  desligarFuncionarioAction,
  readmitirFuncionarioAction,
  updatePessoaAction,
  updateVinculoAction,
} from "../funcionarios.actions";
import { INITIAL_FUNCIONARIO_ACTION_STATE } from "../funcionarios.action-state";
import { funcionarioQueryKeys } from "../funcionarios.queries";
import type {
  FuncionarioPresentation,
  FuncionarioReferencePresentation,
  VinculoPresentation,
} from "./funcionarios-page-content";

export type FuncionarioDialogMode =
  | { type: "NOVO" }
  | { type: "EDITAR_PESSOA"; funcionario: FuncionarioPresentation }
  | {
      type: "EDITAR_VINCULO";
      funcionario: FuncionarioPresentation;
      vinculo: VinculoPresentation;
    }
  | {
      type: "DESLIGAR";
      funcionario: FuncionarioPresentation;
      vinculo: VinculoPresentation;
    }
  | { type: "READMITIR"; funcionario: FuncionarioPresentation }
  | {
      type: "LOTACAO";
      funcionario: FuncionarioPresentation;
      vinculo: VinculoPresentation;
    }
  | { type: "DETALHES"; funcionario: FuncionarioPresentation };

const actionByType = {
  NOVO: createFuncionarioAction,
  EDITAR_PESSOA: updatePessoaAction,
  EDITAR_VINCULO: updateVinculoAction,
  DESLIGAR: desligarFuncionarioAction,
  READMITIR: readmitirFuncionarioAction,
  LOTACAO: alterarLotacaoAction,
} as const;

type DrawerLifecycle = {
  open: boolean;
  requestClose(): void;
  handleOpenChange(open: boolean): void;
};

export function FuncionarioDialog({
  mode,
  references,
  onClose,
}: {
  mode: FuncionarioDialogMode;
  references: FuncionarioReferencePresentation;
  onClose(): void;
}) {
  const [open, setOpen] = useState(true);
  const [origin] = useState(() =>
    typeof document === "undefined" ? null : document.activeElement,
  );
  const requestClose = useCallback(() => setOpen(false), []);
  useEffect(() => {
    if (open) {
      return;
    }

    const closeTimer = window.setTimeout(() => {
      onClose();
      if (
        origin instanceof HTMLElement &&
        (document.activeElement === document.body ||
          document.activeElement?.closest("[data-slot=drawer-content]"))
      )
        origin.focus({ preventScroll: true });
    }, DRAWER_ANIMATION_DURATION_MS);
    return () => window.clearTimeout(closeTimer);
  }, [onClose, open, origin]);
  const lifecycle: DrawerLifecycle = {
    open,
    requestClose,
    handleOpenChange: setOpen,
  };

  if (mode.type === "DETALHES") {
    return (
      <DetailsDialog funcionario={mode.funcionario} lifecycle={lifecycle} />
    );
  }
  return (
    <MutationDialog mode={mode} references={references} lifecycle={lifecycle} />
  );
}

function MutationDialog({
  mode,
  references,
  lifecycle,
}: {
  mode: Exclude<FuncionarioDialogMode, { type: "DETALHES" }>;
  references: FuncionarioReferencePresentation;
  lifecycle: DrawerLifecycle;
}) {
  const queryClient = useQueryClient();
  const { requestClose } = lifecycle;
  const form = useRef<HTMLFormElement>(null);
  const [issue, setIssue] = useState<FieldIssue | null>(null);
  const [section, setSection] = useState("Identificação");
  const sections =
    mode.type === "NOVO"
      ? allSections
      : mode.type === "EDITAR_PESSOA"
        ? allSections.slice(0, 3)
        : [];
  const [state, formAction, pending] = useActionState(
    actionByType[mode.type],
    INITIAL_FUNCIONARIO_ACTION_STATE,
  );
  useEffect(() => {
    if (state.status === "ERRO") {
      const name = errorFields.get(state.mensagem);
      const field = name && form.current?.elements.namedItem(name);
      if (field instanceof HTMLElement)
        setIssue({ field, message: state.mensagem });
      else toast.error(state.mensagem);
      return;
    }

    if (state.status !== "SUCESSO") return;

    void queryClient.invalidateQueries({
      queryKey: funcionarioQueryKeys.all,
    });
    toast.success(state.mensagem);
    requestClose();
  }, [queryClient, requestClose, state]);

  const title = {
    NOVO: "Novo funcionário",
    EDITAR_PESSOA: "Editar dados pessoais",
    EDITAR_VINCULO: "Editar vínculo",
    DESLIGAR: "Registrar desligamento",
    READMITIR: "Readmitir funcionário",
    LOTACAO: "Alterar lotação",
  }[mode.type];
  const person = "funcionario" in mode ? mode.funcionario : null;
  const link = "vinculo" in mode ? mode.vinculo : null;

  return (
    <DialogShell
      title={title}
      lifecycle={lifecycle}
      wide={mode.type === "NOVO" || mode.type === "EDITAR_PESSOA"}
    >
      <form
        ref={form}
        className="flex min-h-0 flex-1 flex-col"
        noValidate
        onChange={() => setIssue(null)}
        onSubmit={(event) => {
          event.preventDefault();
          if (pending || state.status === "SUCESSO") return;
          const target = event.currentTarget;
          const error = firstIssue(target);
          setIssue(error);
          if (error) return;
          const data = new FormData(target);
          startTransition(() => formAction(data));
        }}
      >
        {sections.length > 0 && (
          <nav
            aria-label="Seções da ficha"
            className="flex shrink-0 justify-between gap-2 border-b border-border px-3 text-xs font-semibold sm:px-7 sm:text-sm"
          >
            {sections.map((title) => (
              <button
                key={title}
                type="button"
                aria-current={section === title ? true : undefined}
                className="cursor-pointer border-b-2 border-transparent py-3 text-muted aria-current:border-accent aria-current:text-foreground"
                onClick={() => {
                  const heading = form.current?.querySelector<HTMLElement>(
                    `[data-section="${title}"]`,
                  );
                  heading?.focus({ preventScroll: true });
                  if (heading) scrollToField(heading);
                  setSection(title);
                }}
              >
                {title}
              </button>
            ))}
          </nav>
        )}
        <DrawerBody
          className="grid grid-cols-1 content-start gap-5 scroll-py-4 px-4! py-4! sm:px-7! [&_input]:min-w-0 [&_label]:min-w-0 [&_input]:w-full"
          onScroll={(event) => {
            if (!sections.length) return;
            const body = event.currentTarget;
            const top = body.getBoundingClientRect().top;
            const headings = Array.from(
              body.querySelectorAll<HTMLElement>("[data-section]"),
            );
            const current =
              body.scrollHeight - body.scrollTop - body.clientHeight < 2
                ? headings.at(-1)
                : headings
                    .filter((h) => h.getBoundingClientRect().top <= top + 60)
                    .at(-1);
            setSection(current?.dataset.section ?? sections[0]!);
          }}
        >
          {issue && <FieldFeedback issue={issue} />}
          <AccessContextField />
          {mode.type !== "DESLIGAR" ? (
            <p className="text-sm text-muted">
              <span aria-hidden="true">*</span> Campos obrigatórios
            </p>
          ) : null}
          {mode.type === "NOVO" ? (
            <>
              <PersonFields />
              <SectionTitle title="Vínculo" />
              <LinkFields setores={references.setores} includeCode />
              <AssignmentFields references={references} />
            </>
          ) : null}
          {mode.type === "EDITAR_PESSOA" && person ? (
            <>
              <input type="hidden" name="id" value={person.id} />
              <input type="hidden" name="versao" value={person.versao} />
              <PersonFields person={person} />
            </>
          ) : null}
          {mode.type === "EDITAR_VINCULO" && link ? (
            <>
              <input type="hidden" name="id" value={link.id} />
              <input type="hidden" name="versao" value={link.versao} />
              <p className="rounded-xl bg-surface-muted px-4 py-3 text-sm text-secondary">
                Código{" "}
                <strong className="text-foreground">{link.codigo}</strong>. O
                código original é permanente.
              </p>
              <LinkFields setores={references.setores} link={link} />
            </>
          ) : null}
          {mode.type === "DESLIGAR" && link ? (
            <>
              <input type="hidden" name="id" value={link.id} />
              <input type="hidden" name="versao" value={link.versao} />
              <p className="text-sm leading-6 text-secondary">
                O vínculo{" "}
                <strong className="text-foreground">{link.codigo}</strong> será
                encerrado e sua lotação atual passará para o histórico.
              </p>
              <Field
                label="Data de desligamento"
                name="dataDesligamento"
                type="date"
                required
              />
            </>
          ) : null}
          {mode.type === "READMITIR" && person ? (
            <>
              <input type="hidden" name="funcionarioId" value={person.id} />
              <LinkFields setores={references.setores} includeCode />
              <AssignmentFields references={references} />
            </>
          ) : null}
          {mode.type === "LOTACAO" && link ? (
            <>
              <input type="hidden" name="vinculoId" value={link.id} />
              <p className="text-sm leading-6 text-secondary">
                A lotação atual será encerrada no momento da alteração e
                permanecerá no histórico.
              </p>
              <AssignmentFields
                references={references}
                movement={link.movimentacoes.find((item) => !item.fimEm)}
              />
            </>
          ) : null}
        </DrawerBody>
        <div className="grid shrink-0 grid-cols-2 gap-3 border-t border-border bg-surface p-4 pb-[max(1rem,env(safe-area-inset-bottom))] sm:flex sm:justify-end sm:px-7">
          <button
            type="button"
            onClick={lifecycle.requestClose}
            className="h-11 cursor-pointer rounded-xl border border-border-strong px-4 text-sm font-semibold text-secondary hover:bg-surface-strong active:translate-y-px"
          >
            Cancelar
          </button>
          <SubmitButton
            pending={pending || state.status === "SUCESSO"}
            label={
              mode.type === "DESLIGAR"
                ? "Confirmar desligamento"
                : mode.type === "READMITIR"
                  ? "Confirmar readmissão"
                  : "Salvar"
            }
            danger={mode.type === "DESLIGAR"}
          />
        </div>
      </form>
    </DialogShell>
  );
}

function DialogShell({
  title,
  lifecycle,
  wide = false,
  children,
}: {
  title: string;
  lifecycle: DrawerLifecycle;
  wide?: boolean;
  children: React.ReactNode;
}) {
  return (
    <Drawer open={lifecycle.open} onOpenChange={lifecycle.handleOpenChange}>
      <DrawerContent className={wide ? "max-w-3xl" : "max-w-xl"}>
        <DrawerHeader className="px-4! py-3! sm:px-7!">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-accent-foreground">
              RH/DP
            </p>
            <DrawerTitle className="mt-1">{title}</DrawerTitle>
            <DrawerDescription className="sr-only">
              Formulário do módulo de funcionários
            </DrawerDescription>
          </div>
          <DrawerClose asChild>
            <button
              type="button"
              aria-label="Fechar"
              className="grid size-10 cursor-pointer place-items-center rounded-xl text-muted hover:bg-surface-strong focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
            >
              <IconX aria-hidden="true" size={20} />
            </button>
          </DrawerClose>
        </DrawerHeader>
        {children}
      </DrawerContent>
    </Drawer>
  );
}

const icons = {
  Identificação: IconId,
  Endereço: IconMapPin,
  Contato: IconPhone,
  Vínculo: IconBriefcase,
};
const allSections = Object.keys(icons);
// Limita a rolagem ao corpo para que os atalhos e o rodapé permaneçam fixos.
function scrollToField(element: HTMLElement, center = false) {
  const body = element.closest<HTMLElement>('[data-slot="drawer-body"]');
  if (!body) return;
  const offset =
    element.getBoundingClientRect().top - body.getBoundingClientRect().top;
  body.scrollTop += offset - (center ? body.clientHeight / 2 : 16);
}
function SectionTitle({ title }: { title: keyof typeof icons }) {
  const Icon = icons[title];
  return (
    <h3
      tabIndex={-1}
      data-section={title}
      className="flex items-center gap-2 font-semibold text-foreground outline-offset-2 col-span-full"
    >
      <Icon aria-hidden size={19} />
      {title}
    </h3>
  );
}

type FieldIssue = { field: HTMLElement; message: string };
const errorFields = new Map([
  [new FuncionarioError("CPF_INVALIDO").message, "cpf"],
  [new FuncionarioError("CPF_JA_CADASTRADO").message, "cpf"],
  [new FuncionarioError("CODIGO_DUPLICADO").message, "codigo"],
  [new FuncionarioError("DATAS_INCOERENTES").message, "dataDesligamento"],
  [new FuncionarioError("CARGO_INATIVO_OU_INEXISTENTE").message, "cargoId"],
  [
    new FuncionarioError("CONTRATO_INATIVO_OU_INEXISTENTE").message,
    "contratoId",
  ],
  [new FuncionarioError("SETOR_INVALIDO").message, "setorId"],
]);

function firstIssue(form: HTMLFormElement): FieldIssue | null {
  for (const field of Array.from(form.elements)) {
    if (!(field instanceof HTMLInputElement)) continue;
    const digits = field.value.replace(/\D/g, "");
    if (field.name === "cpf" && digits.length !== 11)
      return { field, message: "Informe um CPF com 11 dígitos." };
    if (field.name === "cep" && digits.length !== 8)
      return { field, message: "Informe um CEP com 8 dígitos." };
    if (field.required && !field.value.trim())
      return {
        field,
        message:
          field.type === "hidden"
            ? "Selecione uma data."
            : "Preencha este campo.",
      };
    if (!field.validity.valid)
      return { field, message: field.validationMessage };
  }
  return null;
}

// Os seletores guardam o valor em um controle oculto. O foco vai para o botão visível.
function FieldFeedback({ issue }: { issue: FieldIssue }) {
  const { field, message } = issue;
  const id = useId();
  const parent = field.parentElement;
  const control = field.matches("input[type=hidden],select")
    ? parent?.querySelector("button")
    : field;
  useEffect(() => {
    if (!control) return;
    control.setAttribute("aria-invalid", "true");
    control.setAttribute("aria-describedby", id);
    control.focus({ preventScroll: true });
    scrollToField(control, true);
    return () => {
      control.removeAttribute("aria-invalid");
      control.removeAttribute("aria-describedby");
    };
  }, [control, id, issue]);
  return (
    parent &&
    createPortal(
      <span
        id={id}
        role="alert"
        className="block text-sm font-medium text-danger"
      >
        {message}
      </span>,
      parent,
    )
  );
}

function PersonFields({ person }: { person?: FuncionarioPresentation }) {
  const fieldsRef = useRef<HTMLDivElement>(null);
  const requestedCeps = useRef(new Set<string>());
  const requestVersion = useRef(0);
  const [cepStatus, setCepStatus] = useState<"IDLE" | "CARREGANDO" | "ERRO">(
    "IDLE",
  );
  const [cepMessage, setCepMessage] = useState("");

  const lookupAddress = useCallback(
    async (event: ChangeEvent<HTMLInputElement>) => {
      const cep = event.currentTarget.value.replace(/\D/g, "");
      const currentVersion = ++requestVersion.current;

      if (cep.length !== 8) {
        setCepStatus("IDLE");
        setCepMessage("");
        return;
      }

      if (requestedCeps.current.has(cep)) {
        return;
      }

      requestedCeps.current.add(cep);
      setCepStatus("CARREGANDO");
      setCepMessage("");

      try {
        const response = await fetchWithAccessContext(
          `/api/rh-dp/funcionarios/endereco?cep=${cep}`,
        );
        const result: {
          bairro?: string | null;
          cidade?: string | null;
          logradouro?: string | null;
          mensagem?: string;
        } = await response.json();

        if (currentVersion !== requestVersion.current) {
          return;
        }

        if (!response.ok) {
          setCepStatus("ERRO");
          setCepMessage(result.mensagem ?? "Não foi possível consultar o CEP.");
          return;
        }

        for (const [name, value] of Object.entries({
          logradouro: result.logradouro,
          bairro: result.bairro,
          cidade: result.cidade,
        })) {
          if (value === null || value === undefined) continue;

          const field = fieldsRef.current?.querySelector<HTMLInputElement>(
            `input[name="${name}"]`,
          );
          if (field) field.value = value;
        }

        setCepStatus("IDLE");
      } catch {
        if (currentVersion !== requestVersion.current) {
          return;
        }

        setCepStatus("ERRO");
        setCepMessage("Não foi possível consultar o CEP.");
      }
    },
    [],
  );

  return (
    <div ref={fieldsRef} className="grid min-w-0 gap-5">
      <div className="grid min-w-0 grid-cols-[minmax(0,0.88fr)_minmax(0,1.12fr)] gap-3 sm:grid-cols-2 sm:gap-4">
        <SectionTitle title="Identificação" />
        <Field
          label="Nome"
          name="nome"
          placeholder="Nome completo"
          maxLength={200}
          required
          defaultValue={person?.nome}
          className="col-span-2"
        />
        <MaskedInput
          label="CPF"
          name="cpf"
          mask="cpf"
          required
          defaultValue={person?.cpf}
        />
        <DatePicker
          label="Data de nascimento"
          name="dataNascimento"
          required
          defaultValue={person?.dataNascimento}
        />
        <div className="grid gap-2 text-sm font-semibold text-secondary">
          <span>
            Sexo <span aria-hidden>*</span>
          </span>
          <Select
            name="sexo"
            defaultValue={person?.sexo ?? "MASCULINO"}
            required
          >
            <SelectTrigger aria-label="Sexo">
              <SelectValue placeholder="Selecione o sexo" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="MASCULINO">Masculino</SelectItem>
              <SelectItem value="FEMININO">Feminino</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <label className="flex items-center gap-2 self-end text-xs sm:text-sm font-medium text-secondary min-h-11">
          <Checkbox
            className="shrink-0"
            name="possuiDeficiencia"
            value="on"
            defaultChecked={person?.possuiDeficiencia}
          />
          <span>
            Pessoa com deficiência<span className="sr-only"> (opcional)</span>
          </span>
        </label>
      </div>
      <div className="grid min-w-0 grid-cols-2 gap-3 border-t border-border pt-4 sm:gap-4">
        <SectionTitle title="Endereço" />
        <MaskedInput
          label="CEP"
          name="cep"
          mask="cep"
          required
          defaultValue={person?.cep}
          onChange={lookupAddress}
        />
        {cepStatus === "CARREGANDO" ? (
          <p className="text-sm text-muted col-span-2" role="status">
            <LoadingLabel>Buscando endereço...</LoadingLabel>
          </p>
        ) : null}
        {cepStatus === "ERRO" ? (
          <p className="text-sm text-danger col-span-2" role="status">
            {cepMessage}
          </p>
        ) : null}
        <Field
          label="Logradouro (opcional)"
          name="logradouro"
          defaultValue={person?.logradouro ?? ""}
        />
        <Field
          label="Endereço (opcional)"
          name="endereco"
          className="col-span-2"
          defaultValue={person?.endereco ?? ""}
        />
        <Field
          label="Bairro (opcional)"
          name="bairro"
          defaultValue={person?.bairro ?? ""}
        />
        <Field
          label="Cidade (opcional)"
          name="cidade"
          defaultValue={person?.cidade ?? ""}
        />
      </div>
      <div className="grid min-w-0 grid-cols-2 gap-3 border-y border-border py-4 sm:gap-4">
        <SectionTitle title="Contato" />
        <MaskedInput
          label="Telefone (opcional)"
          name="telefone"
          mask="telefone"
          defaultValue={person?.telefone ?? ""}
        />
        <MaskedInput
          label="Celular (opcional)"
          name="celular"
          mask="celular"
          defaultValue={person?.celular ?? ""}
        />
      </div>
    </div>
  );
}

function LinkFields({
  setores = [],
  includeCode = false,
  link,
}: {
  setores?: FuncionarioReferencePresentation["setores"];
  includeCode?: boolean;
  link?: VinculoPresentation;
}) {
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      {includeCode ? (
        <Field
          label="Código do vínculo"
          name="codigo"
          maxLength={100}
          required
          defaultValue={link?.codigo}
        />
      ) : null}
      <DatePicker
        label="Data de admissão"
        name="dataAdmissao"
        required
        defaultValue={link?.dataAdmissao}
      />
      <div className="grid gap-2 text-sm">
        Setor (opcional)
        <Select name="setorId" defaultValue={link?.setorId ?? "nenhum"}>
          <SelectTrigger aria-label="Setor">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="nenhum">Sem setor</SelectItem>
            {setores
              .filter((s) => s.ativo || s.id === link?.setorId)
              .map((s) => (
                <SelectItem value={s.id} key={s.id}>
                  {s.nome}
                  {!s.ativo ? " (inativo)" : ""}
                </SelectItem>
              ))}
          </SelectContent>
        </Select>
      </div>
      <Field
        label="Prazo de experiência (dias) (opcional)"
        name="prazoExperienciaDias"
        type="number"
        min="0"
        max="365"
        defaultValue={link?.prazoExperienciaDias ?? ""}
      />
      <DatePicker
        label="Fim do prazo de experiência (opcional)"
        name="fimPrazoExperiencia"
        defaultValue={link?.fimPrazoExperiencia ?? ""}
      />
      <Field
        label="Prorrogação (dias) (opcional)"
        name="prorrogacaoDias"
        type="number"
        min="0"
        max="365"
        defaultValue={link?.prorrogacaoDias ?? ""}
      />
      <DatePicker
        label="Fim da prorrogação (opcional)"
        name="fimProrrogacao"
        defaultValue={link?.fimProrrogacao ?? ""}
      />
    </div>
  );
}

function AssignmentFields({
  references,
  movement,
}: {
  references: FuncionarioReferencePresentation;
  movement?: VinculoPresentation["movimentacoes"][number];
}) {
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <div className="grid gap-2 text-sm font-semibold text-secondary">
        <span>Cargo (opcional)</span>
        <Combobox
          name="cargoId"
          defaultValue={movement?.cargo?.id ?? ""}
          placeholder="Sem cargo"
          searchPlaceholder="Buscar cargo..."
          emptyMessage="Nenhum cargo encontrado."
          ariaLabel="Cargo opcional"
          options={[
            { value: "", label: "Sem cargo" },
            ...references.cargos.map((cargo) => ({
              value: cargo.id,
              label: cargo.nome,
            })),
          ]}
        />
      </div>
      <div className="grid gap-2 text-sm font-semibold text-secondary">
        <span>Centro de custo (opcional)</span>
        <Combobox
          name="contratoId"
          defaultValue={movement?.contrato?.id ?? ""}
          placeholder="Sem centro de custo"
          searchPlaceholder="Buscar centro de custo..."
          emptyMessage="Nenhum centro de custo encontrado."
          ariaLabel="Centro de custo opcional"
          options={[
            { value: "", label: "Sem centro de custo" },
            ...references.contratos.map((contract) => ({
              value: contract.id,
              label: `${contract.nome} | ${contract.codigo}`,
              keywords: [contract.codigo, contract.nome],
            })),
          ]}
        />
      </div>
    </div>
  );
}

const inputClass =
  "h-11 rounded-xl border border-border-strong bg-surface px-3 text-sm text-foreground outline-none focus:border-focus focus:ring-4 focus:ring-focus/25";

function Field({
  label,
  className = "",
  ...props
}: React.InputHTMLAttributes<HTMLInputElement> & { label: string }) {
  return (
    <label
      className={`grid gap-2 text-sm font-semibold text-secondary ${className}`}
    >
      <span>
        {label.endsWith(" (opcional)") ? (
          <>
            {label.replace(" (opcional)", "")}
            <span className="sr-only sm:not-sr-only"> (opcional)</span>
          </>
        ) : (
          label
        )}
        {props.required ? <span aria-hidden="true"> *</span> : null}
      </span>
      <input {...props} name={props.name} className={inputClass} />
    </label>
  );
}

function SubmitButton({
  pending,
  label,
  danger = false,
}: {
  label: string;
  pending: boolean;
  danger?: boolean;
}) {
  return (
    <button
      type="submit"
      disabled={pending}
      className={`inline-flex items-center justify-center gap-2 h-11 sm:min-w-32 cursor-pointer rounded-xl px-4 text-sm font-bold disabled:cursor-wait disabled:opacity-60 active:translate-y-px ${danger ? "bg-danger text-danger-contrast hover:bg-danger-hover" : "bg-accent text-accent-contrast hover:bg-accent-hover"}`}
    >
      {pending ? (
        <LoadingLabel>Salvando...</LoadingLabel>
      ) : (
        <>
          {label === "Salvar" && <IconCheck aria-hidden size={18} />}
          {label}
        </>
      )}
    </button>
  );
}

function DetailsDialog({
  funcionario,
  lifecycle,
}: {
  funcionario: FuncionarioPresentation;
  lifecycle: DrawerLifecycle;
}) {
  return (
    <DialogShell title="Histórico do funcionário" lifecycle={lifecycle} wide>
      <DrawerBody>
        <div className="space-y-7">
          <section>
            <h3 className="text-lg font-semibold text-foreground">
              {funcionario.nome}
            </h3>
            <p className="mt-1 text-sm text-muted">
              CPF {formatCpf(funcionario.cpf)} · {funcionario.idade} anos
            </p>
          </section>
          <section>
            <h3 className="font-semibold text-foreground">
              Vínculos e movimentações
            </h3>
            <div className="mt-3 space-y-4">
              {funcionario.vinculos.length === 0 ? (
                <p className="rounded-xl bg-surface-muted p-4 text-sm text-muted">
                  Nenhum vínculo registrado.
                </p>
              ) : (
                funcionario.vinculos.map((link) => (
                  <article
                    key={link.id}
                    className="rounded-2xl border border-border p-4"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="font-semibold text-foreground">
                          {link.codigo}
                        </p>
                        <p className="text-sm text-muted">
                          Admissão {formatDate(link.dataAdmissao)}
                          {link.dataDesligamento
                            ? ` · Desligamento ${formatDate(link.dataDesligamento)}`
                            : ""}
                        </p>
                      </div>
                      <span
                        className={`rounded-full px-2.5 py-1 text-xs font-semibold ${link.dataDesligamento ? "bg-surface-strong text-secondary" : "bg-accent-soft text-accent-foreground"}`}
                      >
                        {link.dataDesligamento ? "Encerrado" : "Ativo"}
                      </span>
                    </div>
                    <div className="mt-4 overflow-x-auto">
                      <table className="w-full min-w-[560px] text-left text-sm">
                        <thead className="text-xs uppercase tracking-wide text-muted">
                          <tr>
                            <th className="pb-2">Início</th>
                            <th className="pb-2">Fim</th>
                            <th className="pb-2">Cargo</th>
                            <th className="pb-2">Centro de custo</th>
                            <th className="pb-2">Origem</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-border">
                          {link.movimentacoes.map((movement) => (
                            <tr key={movement.inicioEm}>
                              <td className="py-2">
                                {formatDateTime(movement.inicioEm)}
                              </td>
                              <td className="py-2">
                                {movement.fimEm
                                  ? formatDateTime(movement.fimEm)
                                  : "Atual"}
                              </td>
                              <td className="py-2">
                                {movement.cargo?.nome ?? "Não informado"}
                              </td>
                              <td className="py-2">
                                {movement.contrato?.nome ?? "Não informado"}
                              </td>
                              <td className="py-2">
                                {movement.origem === "MANUAL"
                                  ? "Manual"
                                  : "Importação"}
                                {movement.encerramentoIncorporado ? (
                                  <span className="block break-all text-xs">
                                    Encerramento por{" "}
                                    {movement.encerramentoExecutor} ·
                                    Incorporando{" "}
                                    {movement.encerramentoIncorporado}
                                  </span>
                                ) : null}
                                {movement.incorporado ? (
                                  <span className="block break-all text-xs">
                                    Abertura por {movement.executor} ·
                                    Incorporando {movement.incorporado}
                                  </span>
                                ) : null}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </article>
                ))
              )}
            </div>
          </section>
        </div>
      </DrawerBody>
    </DialogShell>
  );
}

function formatCpf(cpf: string) {
  return cpf.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, "$1.$2.$3-$4");
}
function formatDate(value: string) {
  return new Intl.DateTimeFormat("pt-BR", { timeZone: "UTC" }).format(
    new Date(`${value}T00:00:00.000Z`),
  );
}
function formatDateTime(value: string) {
  return new Intl.DateTimeFormat("pt-BR", {
    dateStyle: "short",
    timeStyle: "short",
  }).format(new Date(value));
}
