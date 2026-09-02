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
          "flex w-full items-center justify-between gap-2 whitespace-nowrap text-sm font-semibold text-foreground",
        dropdowns:
          "grid grid-cols-[7rem_5rem] items-center justify-center gap-2",
        dropdown_root:
          "relative flex w-full items-center justify-between gap-2 whitespace-nowrap rounded-lg border border-border bg-surface px-2 py-1 text-sm font-semibold text-secondary outline-none transition-colors focus-within:border-accent focus-within:ring-2 focus-within:ring-focus/30",
        dropdown: "absolute inset-0 h-full w-full cursor-pointer opacity-0",
        chevron: "size-4 shrink-0 fill-slate-500 text-muted",
        month_grid: "w-full border-collapse",
        weekdays: "flex",
        weekday: "w-9 pb-1 text-center text-xs font-medium text-muted",
        weeks: "block",
        week: "mt-1 flex w-full",
        day: "relative size-9 p-0 text-center text-sm",
        day_button:
          "grid size-9 cursor-pointer place-items-center rounded-lg font-medium text-secondary outline-none transition-colors hover:bg-accent-soft hover:text-accent-foreground focus-visible:ring-2 focus-visible:ring-focus",
        selected:
          "[&>button]:bg-accent [&>button]:text-accent-contrast [&>button]:hover:bg-accent-hover [&>button]:hover:text-accent-contrast",
        today:
          "[&>button]:bg-surface-strong [&>button]:font-bold [&>button]:text-foreground",
        outside: "[&>button]:text-muted [&>button]:opacity-60",
        disabled:
          "[&>button]:cursor-not-allowed [&>button]:text-disabled [&>button]:opacity-50",
        hidden: "invisible",
        ...classNames,
      }}
      {...props}
    />
  );
}
