"use client";

import { useState, type InputHTMLAttributes } from "react";

const MAX_CURRENCY_DIGITS = 18;

const inputClass =
  "h-11 min-w-0 rounded-xl border border-slate-300 bg-white px-3 font-normal outline-none focus:border-amber-600 focus:ring-4 focus:ring-amber-500/15 disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-600";

function digitsFromDecimal(value: string | null | undefined): string {
  const trimmed = value?.trim() ?? "";
  if (!trimmed) return "";

  const match = /^(\d+)(?:[.,](\d{1,2}))?$/.exec(trimmed);
  if (!match) return "";

  const integer = match[1] ?? "0";
  const cents = (match[2] ?? "").padEnd(2, "0");
  return `${integer}${cents}`
    .replace(/^0+(?=\d{3})/, "")
    .slice(0, MAX_CURRENCY_DIGITS);
}

function currencyDigits(value: string): string {
  return value.replace(/\D/g, "").slice(0, MAX_CURRENCY_DIGITS);
}

function formatCurrency(digits: string): string {
  if (!digits) return "";

  const padded = digits.padStart(3, "0");
  const integer = padded.slice(0, -2).replace(/^0+(?=\d)/, "");
  const cents = padded.slice(-2);
  const grouped = integer.replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  return `R$ ${grouped},${cents}`;
}

function normalizeCurrency(digits: string): string {
  if (!digits) return "";

  const padded = digits.padStart(3, "0");
  const integer = padded.slice(0, -2).replace(/^0+(?=\d)/, "");
  return `${integer}.${padded.slice(-2)}`;
}

export function CurrencyInput({
  label,
  name,
  defaultValue = "",
  className = "",
  disabled,
  required,
  ...props
}: Omit<
  InputHTMLAttributes<HTMLInputElement>,
  "defaultValue" | "inputMode" | "name" | "onChange" | "type" | "value"
> & {
  defaultValue?: string | null;
  label: string;
  name: string;
}) {
  const [digits, setDigits] = useState(() => digitsFromDecimal(defaultValue));

  return (
    <label
      className={`grid min-w-0 gap-2 text-sm font-semibold text-slate-700 ${className}`}
    >
      <span>
        {label}
        {required ? <span aria-hidden="true"> *</span> : null}
      </span>
      <input
        {...props}
        type="text"
        inputMode="numeric"
        autoComplete="off"
        aria-label={label}
        value={formatCurrency(digits)}
        required={required}
        disabled={disabled}
        onChange={(event) =>
          setDigits(currencyDigits(event.currentTarget.value))
        }
        className={inputClass}
      />
      <input
        type="hidden"
        name={name}
        value={normalizeCurrency(digits)}
        disabled={disabled}
      />
    </label>
  );
}
