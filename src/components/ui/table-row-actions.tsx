"use client";

import { useRef, type ReactElement } from "react";
import { IconDots, type TablerIcon } from "@tabler/icons-react";
import { Button } from "./button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "./dropdown-menu";

type Action = {
  label: string;
  accessibleLabel?: string;
  icon: TablerIcon;
  danger?: boolean;
  disabled?: boolean;
  onSelect(trigger: HTMLButtonElement): void;
};

type Props = {
  name: string;
  primary?: ReactElement | false;
  actions: (Action | false | null | undefined)[];
};

export function TableRowActions({ name, primary, actions }: Props) {
  const trigger = useRef<HTMLButtonElement>(null);
  const selected = useRef<Action | null>(null);
  const available = actions.filter((action): action is Action => !!action);
  const compact = available.length + Number(!!primary) >= 3;
  const limit = compact ? (primary ? 0 : 1) : available.length;
  const menu = available.slice(limit);
  if (!primary && !available.length) return null;
  return (
    <div className="flex items-center justify-end gap-1 whitespace-nowrap">
      {primary}
      {available
        .slice(0, limit)
        .map(
          ({
            label,
            accessibleLabel,
            icon: Icon,
            danger,
            disabled,
            onSelect,
          }) => (
            <Button
              key={label}
              variant="ghost"
              aria-label={accessibleLabel}
              disabled={disabled}
              className={`min-h-9! gap-1.5! rounded-lg! px-2.5! text-xs! pointer-coarse:min-h-11! ${danger ? "text-danger-foreground" : "text-secondary"}`}
              onClick={(event) => onSelect(event.currentTarget)}
            >
              <Icon aria-hidden size={17} />
              {label}
            </Button>
          ),
        )}
      {compact && (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              ref={trigger}
              variant="outline"
              aria-label={`Mais ações de ${name}`}
              className="size-9 min-h-9! rounded-lg! p-0! text-secondary data-[state=open]:border-accent-border data-[state=open]:bg-accent-soft data-[state=open]:text-accent-foreground pointer-coarse:size-11 pointer-coarse:min-h-11!"
            >
              <IconDots size={20} aria-hidden />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent
            align="end"
            collisionPadding={8}
            className="max-h-[var(--radix-dropdown-menu-content-available-height)] max-w-[min(18rem,calc(100vw-1rem))] min-w-52! overflow-y-auto border-border-strong! p-1.5! text-foreground! dark:bg-surface-muted!"
            onCloseAutoFocus={(event) => {
              // Abra o diálogo depois de fechar o menu, com foco no botão que permanece na linha.
              const action = selected.current;
              selected.current = null;
              if (!action || !trigger.current) return;
              event.preventDefault();
              trigger.current.focus({ preventScroll: true });
              action.onSelect(trigger.current);
            }}
          >
            <DropdownMenuLabel className="border-b border-border text-xs! text-muted! [overflow-wrap:anywhere] lg:hidden">
              {name}
            </DropdownMenuLabel>
            {menu.map((action, index) => (
              <MenuAction
                key={action.label}
                action={action}
                divider={
                  !!action.danger && index > 0 && !menu[index - 1].danger
                }
                select={() => {
                  selected.current = action;
                }}
              />
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
      )}
    </div>
  );
}

function MenuAction({
  action,
  divider,
  select,
}: {
  action: Action;
  divider: boolean;
  select(): void;
}) {
  const Icon = action.icon;
  return (
    <>
      {divider && <DropdownMenuSeparator className="mx-1! bg-border!" />}
      <DropdownMenuItem
        aria-label={action.accessibleLabel}
        disabled={action.disabled}
        onSelect={select}
        className={`gap-3 font-medium ${action.danger ? "text-danger-foreground focus:bg-danger-soft! focus:text-danger-foreground!" : ""}`}
      >
        <Icon size={18} aria-hidden />
        {action.label}
      </DropdownMenuItem>
    </>
  );
}
