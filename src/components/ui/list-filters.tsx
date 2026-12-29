"use client";

import { useRef, useState, useSyncExternalStore } from "react";
import {
  IconAdjustmentsHorizontal,
  IconFilter,
  IconSearch,
  IconX,
} from "@tabler/icons-react";
import { Button } from "./button";
import { Combobox, type ComboboxOption } from "./combobox";
import {
  Drawer,
  DrawerBody,
  DrawerContent,
  DrawerHeader,
  DrawerTitle,
  DrawerDescription,
} from "./drawer";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "./select";

type Criterion = {
  name: string;
  label: string;
  value: string;
  options: ComboboxOption[];
  searchPlaceholder?: string;
  emptyMessage?: string;
  additional?: boolean;
};

export function statusCriterion(value: string): Criterion {
  return {
    name: "status",
    label: "Status",
    value,
    options: [
      { value: "TODOS", label: "Todos os status" },
      { value: "ATIVO", label: "Ativos" },
      { value: "INATIVO", label: "Inativos" },
    ],
  };
}

const media = "(max-width: 767px)";
function subscribe(change: () => void) {
  const query = window.matchMedia?.(media);
  query?.addEventListener("change", change);
  return () => query?.removeEventListener("change", change);
}
export function useCompactFilters() {
  return useSyncExternalStore(
    subscribe,
    () => window.matchMedia?.(media).matches ?? false,
    () => false,
  );
}

function Control({ field, mobile }: { field: Criterion; mobile: boolean }) {
  const { name, label, value, options, searchPlaceholder, emptyMessage } =
    field;
  const ariaLabel = "Filtrar por " + label.toLowerCase();
  return (
    <div className="min-w-0">
      {mobile && (
        <p className="mb-1.5 text-sm font-semibold text-secondary">{label}</p>
      )}
      {searchPlaceholder ? (
        <Combobox
          name={name}
          ariaLabel={ariaLabel}
          defaultValue={value}
          options={options}
          placeholder={options[0]!.label}
          searchPlaceholder={searchPlaceholder}
          emptyMessage={emptyMessage}
        />
      ) : (
        <Select name={name} defaultValue={value}>
          <SelectTrigger aria-label={ariaLabel}>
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
      )}
    </div>
  );
}

type Props = {
  search: string;
  placeholder: string;
  compactPlaceholder?: string;
  label?: string;
  maxLength?: number;
  fields: Criterion[];
  onApply: (params: URLSearchParams) => void;
};

export function ListFilters(props: Props) {
  const compact = useCompactFilters();
  const key = JSON.stringify([
    compact,
    props.search,
    ...props.fields.map((field) => field.value),
  ]);
  return <FilterForm key={key} {...props} compact={compact} />;
}

function FilterForm({
  search,
  placeholder,
  label = placeholder,
  compactPlaceholder = placeholder,
  maxLength = 200,
  fields,
  onApply,
  compact,
}: Props & { compact: boolean }) {
  const input = useRef<HTMLInputElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const primary = fields.filter((field) => !field.additional);
  const extra = fields.filter((field) => field.additional);
  const active = fields.filter(
    (field) => field.value !== field.options[0]!.value,
  );
  const [expanded, setExpanded] = useState<boolean | null>(
    () => active.some((field) => field.additional) || null,
  );
  const chips = active.map((field) => ({
    name: field.name,
    label:
      field.label +
      " · " +
      (field.options.find((item) => item.value === field.value)?.label ??
        field.value),
  }));
  if (search) chips.unshift({ name: "busca", label: "Busca · " + search });

  // A primeira opção representa o critério sem restrição. Fora do formulário, vale a consulta confirmada.
  function apply(form?: HTMLFormElement, remove?: string) {
    const data = form && new FormData(form);
    const params = new URLSearchParams();
    const term = (form ? input.current?.value : search)?.trim();
    if (term && remove !== "busca") params.set("busca", term);
    for (const field of fields) {
      const value = String(data?.get(field.name) ?? field.value);
      if (field.name !== remove && value && value !== field.options[0]!.value)
        params.set(field.name, value);
    }
    setOpen(false);
    onApply(params);
  }
  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    apply(event.currentTarget);
  }
  const control = (field: Criterion) => (
    <Control key={field.name} field={field} mobile={compact} />
  );
  const single = primary.length === 1;
  return (
    <div className="@container">
      <form
        onSubmit={submit}
        className="space-y-3 rounded-2xl border border-border bg-surface p-3 sm:p-4"
      >
        <div
          className={
            single && !compact
              ? "grid grid-cols-[minmax(0,1fr)_minmax(9rem,12rem)_auto] items-center gap-3"
              : "flex items-center gap-2"
          }
        >
          <div className="relative min-w-0 flex-1">
            <button
              type="submit"
              aria-label="Pesquisar"
              className="absolute inset-y-0 left-0 grid w-10 cursor-pointer place-items-center rounded-xl text-muted hover:text-foreground"
            >
              <IconSearch size={18} aria-hidden />
            </button>
            <input
              aria-label={label}
              ref={input}
              type="search"
              enterKeyHint="search"
              name="busca"
              defaultValue={search}
              placeholder={compact ? compactPlaceholder : placeholder}
              maxLength={maxLength}
              className="h-11 w-full rounded-xl border border-border-strong bg-surface pl-10 pr-2 text-sm outline-none focus:border-focus focus:ring-4 focus:ring-focus/25"
            />
          </div>
          {compact ? (
            <Button
              ref={trigger}
              variant="outline"
              className="min-h-11! px-3!"
              aria-haspopup="dialog"
              aria-expanded={open}
              onClick={() => setOpen(true)}
            >
              <IconAdjustmentsHorizontal size={17} aria-hidden />
              Filtros{chips.length ? " (" + chips.length + ")" : ""}
            </Button>
          ) : single ? (
            <>
              {primary.map(control)}
              <FilterButton />
            </>
          ) : (
            extra.length > 0 && (
              <Button
                variant="outline"
                className="min-h-11!"
                aria-expanded={!!expanded}
                onClick={() => setExpanded(!expanded)}
              >
                <IconAdjustmentsHorizontal size={18} aria-hidden />
                Mais filtros
              </Button>
            )
          )}
        </div>
        {!compact && !single && (
          <>
            <div
              className={
                primary.length === 4
                  ? "grid grid-cols-2 items-center gap-3 @min-[48rem]:grid-cols-[repeat(4,minmax(0,1fr))_auto]"
                  : "grid grid-cols-2 items-center gap-3 @min-[42rem]:grid-cols-[repeat(3,minmax(0,1fr))_auto]"
              }
            >
              {primary.map(control)}
              <FilterButton />
            </div>
            {expanded !== null && extra.length > 0 && (
              <div hidden={!expanded}>
                <div className="grid grid-cols-2 gap-3 @min-[48rem]:grid-cols-4">
                  {extra.map(control)}
                </div>
              </div>
            )}
          </>
        )}
        {chips.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 text-xs font-medium max-md:max-h-24 max-md:overflow-y-auto">
            <span className="text-muted">
              {chips.length} {chips.length === 1 ? "filtro" : "filtros"}
            </span>
            {chips.map((chip) => (
              <button
                key={chip.name}
                type="button"
                aria-label={"Remover " + chip.label}
                className="flex max-w-full cursor-pointer items-center gap-2 rounded-full bg-surface-muted px-3 py-2 text-secondary hover:bg-surface-strong"
                onClick={() => apply(undefined, chip.name)}
              >
                <span className="truncate">{chip.label}</span>
                <IconX aria-hidden size={14} className="shrink-0" />
              </button>
            ))}
            <button
              type="button"
              className="cursor-pointer p-2 font-semibold text-accent-foreground underline"
              onClick={() => onApply(new URLSearchParams())}
            >
              Limpar filtros
            </button>
          </div>
        )}
      </form>
      {compact && (
        <Drawer open={open} onOpenChange={setOpen}>
          <DrawerContent
            className="max-w-md"
            onCloseAutoFocus={(event) => {
              event.preventDefault();
              trigger.current?.focus();
            }}
          >
            <DrawerHeader>
              <div>
                <DrawerTitle>Filtros</DrawerTitle>
                <DrawerDescription>
                  Selecione os critérios e toque em Aplicar.
                </DrawerDescription>
              </div>
            </DrawerHeader>
            <form onSubmit={submit} className="flex min-h-0 flex-1 flex-col">
              <DrawerBody className="space-y-4">
                {primary.map(control)}
                {extra.length > 0 && (
                  <h3 className="border-t border-border pt-4 font-semibold">
                    Mais filtros
                  </h3>
                )}
                {extra.map(control)}
              </DrawerBody>
              <footer className="grid grid-cols-2 gap-3 border-t border-border p-4">
                <Button variant="outline" onClick={() => setOpen(false)}>
                  Cancelar
                </Button>
                <Button type="submit">Aplicar</Button>
              </footer>
            </form>
          </DrawerContent>
        </Drawer>
      )}
    </div>
  );
}

function FilterButton() {
  return (
    <Button type="submit" className="min-h-11!">
      <IconFilter aria-hidden size={17} />
      Filtrar
    </Button>
  );
}
