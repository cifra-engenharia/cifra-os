import type { ComponentProps } from "react";

const tones = {
  neutral: "bg-surface-muted text-secondary border-border",
  success: "bg-success-soft text-success-foreground border-success/25",
  danger: "bg-danger-soft text-danger-foreground border-danger/25",
  accent: "bg-accent-soft text-accent-foreground border-accent-border",
};
export function Badge({
  className = "",
  variant = "neutral",
  ...props
}: ComponentProps<"span"> & { variant?: keyof typeof tones }) {
  return (
    <span
      data-slot="badge"
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium ${tones[variant]} ${className}`}
      {...props}
    />
  );
}
