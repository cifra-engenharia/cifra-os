"use client";

import { useState, type InputHTMLAttributes } from "react";

import { formatMaskedInput, type InputMask } from "@/core/forms/input-masks";

const metadataByMask: Record<
  InputMask,
  Pick<InputHTMLAttributes<HTMLInputElement>, "autoComplete" | "maxLength"> & {
    inputMode: "numeric" | "tel";
    placeholder: string;
    type: "text" | "tel";
  }
> = {
  cpf: {
    autoComplete: "off",
    inputMode: "numeric",
    maxLength: 14,
    placeholder: "000.000.000-00",
    type: "text",
  },
  cep: {
    autoComplete: "postal-code",
    inputMode: "numeric",
    maxLength: 9,
    placeholder: "00000-000",
    type: "text",
  },
  telefone: {
    autoComplete: "tel",
    inputMode: "tel",
    maxLength: 14,
    placeholder: "(00) 0000-0000",
    type: "tel",
  },
  celular: {
    autoComplete: "tel",
    inputMode: "tel",
    maxLength: 15,
    placeholder: "(00) 00000-0000",
    type: "tel",
  },
};

const inputClass =
  "h-11 rounded-xl border border-border-strong bg-surface px-3 text-sm text-foreground outline-none placeholder:text-muted focus:border-focus focus:ring-4 focus:ring-focus/25";

export function MaskedInput({
  label,
  mask,
  name,
  defaultValue = "",
  className = "",
  onChange,
  ...props
}: Omit<
  InputHTMLAttributes<HTMLInputElement>,
  "defaultValue" | "inputMode" | "maxLength" | "name" | "type" | "value"
> & {
  defaultValue?: string | null;
  label: string;
  mask: InputMask;
  name: string;
}) {
  const [value, setValue] = useState(() =>
    formatMaskedInput(mask, defaultValue ?? ""),
  );
  const metadata = metadataByMask[mask];

  return (
    <label
      className={`grid gap-2 text-sm font-semibold text-secondary ${className}`}
    >
      <span>
        {label}
        {props.required ? <span aria-hidden="true"> *</span> : null}
      </span>
      <input
        {...props}
        {...metadata}
        name={name}
        value={value}
        onChange={(event) => {
          setValue(formatMaskedInput(mask, event.currentTarget.value));
          onChange?.(event);
        }}
        className={inputClass}
      />
    </label>
  );
}
