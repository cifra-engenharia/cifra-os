"use client";

import type { ComponentProps } from "react";

import * as SelectPrimitive from "@radix-ui/react-select";
import { IconCheck, IconChevronDown, IconChevronUp } from "@tabler/icons-react";

function joinClassNames(...classes: Array<string | undefined>) {
  return classes.filter(Boolean).join(" ");
}

export function Select(props: ComponentProps<typeof SelectPrimitive.Root>) {
  return <SelectPrimitive.Root data-slot="select" {...props} />;
}

export function SelectValue(
  props: ComponentProps<typeof SelectPrimitive.Value>,
) {
  return <SelectPrimitive.Value data-slot="select-value" {...props} />;
}

export function SelectTrigger({
  className,
  children,
  ...props
}: ComponentProps<typeof SelectPrimitive.Trigger>) {
  return (
    <SelectPrimitive.Trigger
      data-slot="select-trigger"
      className={joinClassNames(
        "group flex h-11 w-full cursor-pointer items-center justify-between gap-2 rounded-xl border border-border-strong bg-surface px-3 text-sm text-foreground outline-none transition-colors data-[placeholder]:text-muted hover:border-accent focus:border-focus focus:ring-4 focus:ring-focus/25 disabled:cursor-not-allowed disabled:opacity-50 [&>span]:truncate",
        className,
      )}
      {...props}
    >
      {children}
      <SelectPrimitive.Icon asChild>
        <IconChevronDown
          aria-hidden="true"
          size={17}
          stroke={1.8}
          className="shrink-0 text-muted transition-transform duration-200 group-data-[state=open]:rotate-180"
        />
      </SelectPrimitive.Icon>
    </SelectPrimitive.Trigger>
  );
}

export function SelectContent({
  className,
  children,
  position = "popper",
  ...props
}: ComponentProps<typeof SelectPrimitive.Content>) {
  return (
    <SelectPrimitive.Portal>
      <SelectPrimitive.Content
        data-slot="select-content"
        position={position}
        className={joinClassNames(
          "relative z-[100] max-h-72 min-w-[8rem] overflow-hidden rounded-xl border border-border bg-surface text-secondary shadow-lg shadow-slate-950/10 data-[side=bottom]:translate-y-1 data-[side=top]:-translate-y-1",
          position === "popper"
            ? "w-[var(--radix-select-trigger-width)]"
            : undefined,
          className,
        )}
        {...props}
      >
        <SelectScrollUpButton />
        <SelectPrimitive.Viewport className="p-1">
          {children}
        </SelectPrimitive.Viewport>
        <SelectScrollDownButton />
      </SelectPrimitive.Content>
    </SelectPrimitive.Portal>
  );
}

export function SelectItem({
  className,
  children,
  ...props
}: ComponentProps<typeof SelectPrimitive.Item>) {
  return (
    <SelectPrimitive.Item
      data-slot="select-item"
      className={joinClassNames(
        "relative flex min-h-10 cursor-pointer select-none items-center rounded-lg py-2 pl-3 pr-9 text-sm outline-none transition-colors focus:bg-accent-soft focus:text-accent-foreground data-[disabled]:pointer-events-none data-[disabled]:opacity-50",
        className,
      )}
      {...props}
    >
      <SelectPrimitive.ItemText>{children}</SelectPrimitive.ItemText>
      <span className="absolute right-3 grid size-4 place-items-center text-accent-foreground">
        <SelectPrimitive.ItemIndicator>
          <IconCheck aria-hidden="true" size={16} stroke={2.2} />
        </SelectPrimitive.ItemIndicator>
      </span>
    </SelectPrimitive.Item>
  );
}

export function SelectSeparator({
  className,
  ...props
}: ComponentProps<typeof SelectPrimitive.Separator>) {
  return (
    <SelectPrimitive.Separator
      data-slot="select-separator"
      className={joinClassNames("-mx-1 my-1 h-px bg-surface-strong", className)}
      {...props}
    />
  );
}

function SelectScrollUpButton({
  className,
  ...props
}: ComponentProps<typeof SelectPrimitive.ScrollUpButton>) {
  return (
    <SelectPrimitive.ScrollUpButton
      className={joinClassNames(
        "flex h-7 cursor-default items-center justify-center bg-surface text-muted",
        className,
      )}
      {...props}
    >
      <IconChevronUp aria-hidden="true" size={16} stroke={1.8} />
    </SelectPrimitive.ScrollUpButton>
  );
}

function SelectScrollDownButton({
  className,
  ...props
}: ComponentProps<typeof SelectPrimitive.ScrollDownButton>) {
  return (
    <SelectPrimitive.ScrollDownButton
      className={joinClassNames(
        "flex h-7 cursor-default items-center justify-center bg-surface text-muted",
        className,
      )}
      {...props}
    >
      <IconChevronDown aria-hidden="true" size={16} stroke={1.8} />
    </SelectPrimitive.ScrollDownButton>
  );
}
