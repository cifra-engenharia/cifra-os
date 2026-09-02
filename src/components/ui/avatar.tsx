"use client";

import type { ComponentProps } from "react";

function joinClassNames(...classes: Array<string | undefined>) {
  return classes.filter(Boolean).join(" ");
}

export function Avatar({ className, ...props }: ComponentProps<"span">) {
  return (
    <span
      data-slot="avatar"
      className={joinClassNames(
        "relative flex size-10 shrink-0 overflow-hidden rounded-xl",
        className,
      )}
      {...props}
    />
  );
}

export function AvatarFallback({
  className,
  ...props
}: ComponentProps<"span">) {
  return (
    <span
      data-slot="avatar-fallback"
      className={joinClassNames(
        "flex size-full items-center justify-center bg-accent-soft text-xs font-bold text-accent-foreground",
        className,
      )}
      {...props}
    />
  );
}
