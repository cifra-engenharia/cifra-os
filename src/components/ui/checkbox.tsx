"use client";

import type { ComponentProps } from "react";
import { Checkbox as CheckboxPrimitive } from "@base-ui/react/checkbox";
import { IconCheck } from "@tabler/icons-react";

export function Checkbox({
  className = "",
  ...props
}: ComponentProps<typeof CheckboxPrimitive.Root>) {
  return (
    <CheckboxPrimitive.Root
      data-slot="checkbox"
      className={`inline-flex size-5 shrink-0 cursor-pointer items-center justify-center rounded-md border border-border-strong bg-surface outline-offset-2 focus-visible:outline-2 focus-visible:outline-focus data-[checked]:border-accent data-[checked]:bg-accent data-[checked]:text-accent-contrast data-[disabled]:cursor-not-allowed data-[disabled]:opacity-50 ${className}`}
      {...props}
    >
      <CheckboxPrimitive.Indicator data-slot="checkbox-indicator">
        <IconCheck aria-hidden="true" size={16} stroke={2.5} />
      </CheckboxPrimitive.Indicator>
    </CheckboxPrimitive.Root>
  );
}
