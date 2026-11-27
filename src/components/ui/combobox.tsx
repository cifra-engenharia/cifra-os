"use client";

import { useId, useMemo, useState } from "react";

import { IconCheck, IconSelector } from "@tabler/icons-react";

import {
  Command,
  CommandEmpty,
  CommandInput,
  CommandItem,
  CommandList,
} from "./command";
import { Popover, PopoverContent, PopoverTrigger } from "./popover";

export type ComboboxOption = {
  value: string;
  label: string;
  keywords?: string[];
};

export function Combobox({
  name,
  options,
  defaultValue = "",
  placeholder,
  searchPlaceholder = "Buscar...",
  emptyMessage = "Nenhuma opção encontrada.",
  ariaLabel,
  required = false,
  onSearch,
  onOpenChange,
  onChange,
}: {
  name: string;
  options: ComboboxOption[];
  defaultValue?: string;
  placeholder: string;
  searchPlaceholder?: string;
  emptyMessage?: string;
  ariaLabel: string;
  required?: boolean;
  onOpenChange?: (aberto: boolean) => void;
  onSearch?: (value: string) => void;
  onChange?: (value: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [value, setValue] = useState(defaultValue);
  const listboxId = useId();

  const selectedOption = useMemo(
    () => options.find((option) => option.value === value),
    [options, value],
  );

  return (
    <>
      <input type="hidden" name={name} value={value} />
      <Popover
        open={open}
        onOpenChange={(aberto) => {
          setOpen(aberto);
          onOpenChange?.(aberto);
        }}
      >
        <PopoverTrigger asChild>
          <button
            type="button"
            role="combobox"
            aria-label={ariaLabel}
            aria-required={required}
            aria-controls={listboxId}
            aria-expanded={open}
            className="flex h-11 w-full cursor-pointer items-center justify-between gap-2 rounded-xl border border-border-strong bg-surface px-3 text-left text-sm text-foreground outline-none transition-colors hover:border-accent focus:border-focus focus:ring-4 focus:ring-focus/25"
          >
            <span
              className={selectedOption ? "truncate" : "truncate text-muted"}
            >
              {selectedOption?.label ?? placeholder}
            </span>
            <IconSelector
              aria-hidden="true"
              size={17}
              stroke={1.8}
              className="shrink-0 text-muted"
            />
          </button>
        </PopoverTrigger>
        <PopoverContent
          align="start"
          aria-label={`${ariaLabel}: opções`}
          className="w-[var(--radix-popover-trigger-width)] min-w-64"
        >
          <Command
            label={ariaLabel}
            shouldFilter={onSearch ? false : undefined}
          >
            <CommandInput
              aria-label={`Buscar em ${ariaLabel.toLocaleLowerCase("pt-BR")}`}
              placeholder={searchPlaceholder}
              onValueChange={onSearch}
            />
            <CommandList id={listboxId}>
              <CommandEmpty>{emptyMessage}</CommandEmpty>
              {options.map((option) => (
                <CommandItem
                  key={option.value || "empty"}
                  value={option.value || "__empty__"}
                  keywords={[option.label, ...(option.keywords ?? [])]}
                  onSelect={() => {
                    setValue(option.value);
                    onChange?.(option.value);
                    setOpen(false);
                    onOpenChange?.(false);
                  }}
                >
                  <IconCheck
                    aria-hidden="true"
                    size={16}
                    stroke={2.2}
                    className={
                      value === option.value
                        ? "shrink-0 text-accent-foreground opacity-100"
                        : "shrink-0 opacity-0"
                    }
                  />
                  <span className="truncate">{option.label}</span>
                </CommandItem>
              ))}
            </CommandList>
          </Command>
        </PopoverContent>
      </Popover>
    </>
  );
}
