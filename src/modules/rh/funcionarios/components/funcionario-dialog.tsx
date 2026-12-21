"use client";

import { LoadingLabel } from "@/components/ui/loading-indicator";
import { fetchWithAccessContext } from "@/modules/auth/incorporacao/fetch-with-access-context";

import { AccessContextField } from "@/modules/auth/incorporacao/incorporacao.client";

import {
  useActionState,
  useCallback,
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
} from "react";
import { useFormStatus } from "react-dom";

import { IconX } from "@tabler/icons-react";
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
  const requestClose = useCallback(() => setOpen(false), []);
  useEffect(() => {
    if (open) {
      return;
    }

    const closeTimer = window.setTimeout(onClose, DRAWER_ANIMATION_DURATION_MS);
    return () => window.clearTimeout(closeTimer);
  }, [onClose, open]);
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
  const [state, formAction] = useActionState(
    actionByType[mode.type],
    INITIAL_FUNCIONARIO_ACTION_STATE,
  );
  useEffect(() => {
    if (state.status === "ERRO") {
      toast.error(state.mensagem);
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
      <form action={formAction} className="grid gap-5">
        <AccessContextField />
        {mode.type !== "DESLIGAR" ? (
          <p className="text-sm text-muted">
            <span aria-hidden="true">*</span> Campos obrigatórios
          </p>
        ) : null}
        {mode.type === "NOVO" ? (
          <>
            <SectionTitle
              title="Dados pessoais"
              description="A pessoa será identificada pelo CPF normalizado."
            />
            <PersonFields />
            <SectionTitle
              title="Primeiro vínculo"
              description="As datas de experiência serão salvas exatamente como informadas."
            />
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
              Código <strong className="text-foreground">{link.codigo}</strong>.
              O código original é permanente.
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

        <div className="flex justify-end gap-3 border-t border-border pt-5">
          <button
            type="button"
            onClick={lifecycle.requestClose}
            className="h-10 cursor-pointer rounded-xl px-4 text-sm font-semibold text-secondary hover:bg-surface-strong active:translate-y-px"
          >
            Cancelar
          </button>
          <SubmitButton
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
        <DrawerHeader>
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
        <DrawerBody>{children}</DrawerBody>
      </DrawerContent>
    </Drawer>
  );
}

function SectionTitle({
  title,
  description,
}: {
  title: string;
  description: string;
}) {
  return (
    <div className="border-b border-border pb-3">
      <h3 className="font-semibold text-foreground">{title}</h3>
      <p className="mt-1 text-sm text-muted">{description}</p>
    </div>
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
    <div ref={fieldsRef} className="grid gap-4 sm:grid-cols-2">
      <Field
        label="Nome"
        name="nome"
        required
        defaultValue={person?.nome}
        className="sm:col-span-2"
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
        <span>Sexo</span>
        <Select name="sexo" defaultValue={person?.sexo ?? "MASCULINO"} required>
          <SelectTrigger aria-label="Sexo">
            <SelectValue placeholder="Selecione o sexo" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="MASCULINO">Masculino</SelectItem>
            <SelectItem value="FEMININO">Feminino</SelectItem>
          </SelectContent>
        </Select>
      </div>
      <MaskedInput
        label="CEP"
        name="cep"
        mask="cep"
        required
        defaultValue={person?.cep}
        onChange={lookupAddress}
      />
      {cepStatus === "CARREGANDO" ? (
        <p className="text-sm text-muted sm:col-span-2" role="status">
          <LoadingLabel>Buscando endereço...</LoadingLabel>
        </p>
      ) : null}
      {cepStatus === "ERRO" ? (
        <p className="text-sm text-danger sm:col-span-2" role="status">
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
      <label className="flex min-h-11 items-center gap-3 rounded-xl border border-border px-3 text-sm font-semibold text-secondary sm:col-span-2">
        <input
          type="checkbox"
          name="possuiDeficiencia"
          defaultChecked={person?.possuiDeficiencia}
          className="size-4 accent-amber-500"
        />
        Pessoa com deficiência (opcional)
      </label>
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
        {label}
        {props.required ? <span aria-hidden="true"> *</span> : null}
      </span>
      <input {...props} name={props.name} className={inputClass} />
    </label>
  );
}

function SubmitButton({
  label,
  danger = false,
}: {
  label: string;
  danger?: boolean;
}) {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      disabled={pending}
      className={`h-10 min-w-32 cursor-pointer rounded-xl px-4 text-sm font-bold disabled:cursor-wait disabled:opacity-60 active:translate-y-px ${danger ? "bg-danger text-danger-contrast hover:bg-danger-hover" : "bg-accent text-accent-contrast hover:bg-accent-hover"}`}
    >
      {pending ? <LoadingLabel>Salvando...</LoadingLabel> : label}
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
                                  {movement.encerramentoExecutor} · Incorporando{" "}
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
