"use client";

import type { ComponentProps } from "react";

import { ptBR } from "date-fns/locale";
import { DayPicker } from "react-day-picker";

function joinClassNames(...classes: Array<string | undefined>) {
  return classes.filter(Boolean).join(" ");
}

export function Calendar({
  className,
  classNames,
  locale = ptBR,
  showOutsideDays = true,
  ...props
}: ComponentProps<typeof DayPicker>) {
  return (
    <DayPicker
      locale={locale}
      showOutsideDays={showOutsideDays}
      className={joinClassNames("w-fit p-3", className)}
      classNames={{
        root: "w-fit",
        months: "flex flex-col",
        month: "space-y-3",
        month_caption: "flex h-10 items-center justify-center",
        caption_label:
          "flex w-full items-center justify-between gap-2 whitespace-nowrap text-sm font-semibold text-slate-900",
        dropdowns:
          "grid grid-cols-[7rem_5rem] items-center justify-center gap-2",
        dropdown_root:
          "relative flex w-full items-center justify-between gap-2 whitespace-nowrap rounded-lg border border-slate-200 bg-white px-2 py-1 text-sm font-semibold text-slate-800 outline-none transition-colors focus-within:border-amber-500 focus-within:ring-2 focus-within:ring-amber-500/20",
        dropdown: "absolute inset-0 h-full w-full cursor-pointer opacity-0",
        chevron: "size-4 shrink-0 fill-slate-500 text-slate-500",
        month_grid: "w-full border-collapse",
        weekdays: "flex",
        weekday: "w-9 pb-1 text-center text-xs font-medium text-slate-500",
        weeks: "block",
        week: "mt-1 flex w-full",
        day: "relative size-9 p-0 text-center text-sm",
        day_button:
          "grid size-9 cursor-pointer place-items-center rounded-lg font-medium text-slate-700 outline-none transition-colors hover:bg-amber-50 hover:text-amber-900 focus-visible:ring-2 focus-visible:ring-amber-600",
        selected:
          "[&>button]:bg-amber-400 [&>button]:text-slate-950 [&>button]:hover:bg-amber-300 [&>button]:hover:text-slate-950",
        today:
          "[&>button]:bg-slate-100 [&>button]:font-bold [&>button]:text-slate-950",
        outside: "[&>button]:text-slate-400 [&>button]:opacity-60",
        disabled:
          "[&>button]:cursor-not-allowed [&>button]:text-slate-300 [&>button]:opacity-50",
        hidden: "invisible",
        ...classNames,
      }}
      {...props}
    />
  );
}
