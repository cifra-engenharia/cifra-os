"use client";

import type { ComponentProps } from "react";
import { Switch as SwitchPrimitive } from "@base-ui/react/switch";

type SwitchProps = Omit<
  ComponentProps<typeof SwitchPrimitive.Root>,
  "className"
> & { className?: string };

export function Switch({ className = "", ...props }: SwitchProps) {
  return (
    <SwitchPrimitive.Root
      data-slot="switch"
      className={`inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border border-border-strong bg-surface-strong p-0.5 outline-offset-2 focus-visible:outline-2 focus-visible:outline-focus data-[checked]:border-accent data-[checked]:bg-accent data-[disabled]:cursor-not-allowed data-[disabled]:opacity-50 ${className}`}
      {...props}
    >
      <SwitchPrimitive.Thumb
        data-slot="switch-thumb"
        className="pointer-events-none size-[18px] rounded-full bg-muted motion-safe:transition-transform data-[checked]:translate-x-5 data-[checked]:bg-accent-contrast"
      />
    </SwitchPrimitive.Root>
  );
}
