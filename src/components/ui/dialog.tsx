"use client";

import type { ComponentProps } from "react";

import { Dialog as DialogPrimitive } from "@base-ui/react/dialog";

function joinClassNames(...classes: Array<string | undefined>) {
  return classes.filter(Boolean).join(" ");
}

export function Dialog(props: ComponentProps<typeof DialogPrimitive.Root>) {
  return <DialogPrimitive.Root data-slot="dialog" {...props} />;
}

export function DialogTrigger(
  props: ComponentProps<typeof DialogPrimitive.Trigger>,
) {
  return <DialogPrimitive.Trigger data-slot="dialog-trigger" {...props} />;
}

export function DialogClose(
  props: ComponentProps<typeof DialogPrimitive.Close>,
) {
  return <DialogPrimitive.Close data-slot="dialog-close" {...props} />;
}

export function DialogContent({
  className,
  children,
  ...props
}: ComponentProps<typeof DialogPrimitive.Popup>) {
  return (
    <DialogPrimitive.Portal>
      <DialogPrimitive.Backdrop
        data-slot="dialog-overlay"
        className="fixed inset-0 z-[80] bg-overlay"
      />
      <DialogPrimitive.Viewport className="fixed inset-0 z-[90] grid place-items-center p-4">
        <DialogPrimitive.Popup
          data-slot="dialog-content"
          className={
            typeof className === "function"
              ? (state) =>
                  joinClassNames(
                    "flex max-h-[calc(100dvh-2rem)] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-border bg-surface text-foreground shadow-2xl shadow-slate-950/20 outline-none",
                    className(state),
                  )
              : joinClassNames(
                  "flex max-h-[calc(100dvh-2rem)] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-border bg-surface text-foreground shadow-2xl shadow-slate-950/20 outline-none",
                  className,
                )
          }
          {...props}
        >
          {children}
        </DialogPrimitive.Popup>
      </DialogPrimitive.Viewport>
    </DialogPrimitive.Portal>
  );
}

export function DialogHeader({ className, ...props }: ComponentProps<"div">) {
  return (
    <div
      data-slot="dialog-header"
      className={joinClassNames(
        "flex shrink-0 items-start justify-between gap-4 border-b border-border px-5 py-5 sm:px-7",
        className,
      )}
      {...props}
    />
  );
}

export function DialogTitle({
  className,
  ...props
}: ComponentProps<typeof DialogPrimitive.Title>) {
  return (
    <DialogPrimitive.Title
      data-slot="dialog-title"
      className={
        typeof className === "function"
          ? (state) => joinClassNames("text-xl font-semibold", className(state))
          : joinClassNames("text-xl font-semibold", className)
      }
      {...props}
    />
  );
}

export function DialogDescription({
  className,
  ...props
}: ComponentProps<typeof DialogPrimitive.Description>) {
  return (
    <DialogPrimitive.Description
      data-slot="dialog-description"
      className={
        typeof className === "function"
          ? (state) => joinClassNames("text-sm text-muted", className(state))
          : joinClassNames("text-sm text-muted", className)
      }
      {...props}
    />
  );
}
