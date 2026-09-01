"use client";

import { useState } from "react";

import { IconCalendar } from "@tabler/icons-react";
import { format, isValid, parse } from "date-fns";
import { ptBR } from "date-fns/locale";

import { Calendar } from "./calendar";
import { Popover, PopoverContent, PopoverTrigger } from "./popover";

const DATE_PICKER_START_MONTH = new Date(1900, 0);
const DATE_PICKER_END_MONTH = new Date(2100, 11);

function parseDateInput(value?: string) {
  if (!value) {
    return undefined;
  }

  const parsedDate = parse(value, "yyyy-MM-dd", new Date());
  return isValid(parsedDate) ? parsedDate : undefined;
}

export function DatePicker({
  name,
  label,
  required = false,
  defaultValue,
}: {
  name: string;
  label: string;
  required?: boolean;
  defaultValue?: string;
}) {
  const [open, setOpen] = useState(false);
  const [date, setDate] = useState<Date | undefined>(() =>
    parseDateInput(defaultValue),
  );
  const serializedDate = date ? format(date, "yyyy-MM-dd") : "";

  return (
    <label className="grid gap-2 text-sm font-semibold text-slate-700">
      <span>
        {label}
        {required ? <span aria-hidden="true"> *</span> : null}
      </span>
      <input
        type="hidden"
        name={name}
        value={serializedDate}
        required={required}
      />
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <button
            type="button"
            aria-label={label}
            aria-expanded={open}
            aria-haspopup="dialog"
            className="flex h-11 w-full cursor-pointer items-center justify-between gap-2 rounded-xl border border-slate-300 bg-white px-3 text-left text-sm text-[#19191a] outline-none transition-colors hover:border-amber-400 focus:border-amber-600 focus:ring-4 focus:ring-amber-500/15"
          >
            <span className={date ? "truncate" : "truncate text-slate-500"}>
              {date
                ? format(date, "dd/MM/yyyy", { locale: ptBR })
                : "Selecione uma data"}
            </span>
            <IconCalendar
              aria-hidden="true"
              size={17}
              stroke={1.8}
              className="shrink-0 text-slate-500"
            />
          </button>
        </PopoverTrigger>
        <PopoverContent align="start" className="w-auto">
          <Calendar
            mode="single"
            selected={date}
            defaultMonth={date}
            captionLayout="dropdown"
            hideNavigation
            startMonth={DATE_PICKER_START_MONTH}
            endMonth={DATE_PICKER_END_MONTH}
            onSelect={(selectedDate) => {
              setDate(selectedDate);
              if (selectedDate) {
                setOpen(false);
              }
            }}
          />
        </PopoverContent>
      </Popover>
    </label>
  );
}
