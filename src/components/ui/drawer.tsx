"use client";

import type { ComponentProps, CSSProperties } from "react";

import { Drawer as DrawerPrimitive } from "vaul";

export const DRAWER_ANIMATION_DURATION_MS = 500;

function joinClassNames(...classes: Array<string | undefined>) {
  return classes.filter(Boolean).join(" ");
}

export function Drawer({
  direction = "right",
  ...props
}: ComponentProps<typeof DrawerPrimitive.Root>) {
  return (
    <DrawerPrimitive.Root data-slot="drawer" direction={direction} {...props} />
  );
}

export function DrawerClose(
  props: ComponentProps<typeof DrawerPrimitive.Close>,
) {
  return <DrawerPrimitive.Close data-slot="drawer-close" {...props} />;
}

export function DrawerPortal(
  props: ComponentProps<typeof DrawerPrimitive.Portal>,
) {
  return <DrawerPrimitive.Portal data-slot="drawer-portal" {...props} />;
}

export function DrawerOverlay({
  className,
  ...props
}: ComponentProps<typeof DrawerPrimitive.Overlay>) {
  return (
    <DrawerPrimitive.Overlay
      data-slot="drawer-overlay"
      className={joinClassNames(
        "fixed inset-0 z-[80] bg-slate-950/40",
        className,
      )}
      {...props}
    />
  );
}

export function DrawerContent({
  className,
  children,
  style,
  ...props
}: ComponentProps<typeof DrawerPrimitive.Content>) {
  return (
    <DrawerPortal>
      <DrawerOverlay />
      <DrawerPrimitive.Content
        data-slot="drawer-content"
        data-vaul-custom-container="true"
        className={joinClassNames(
          "fixed inset-y-2 right-2 z-[90] flex h-auto w-[calc(100%-1rem)] flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white text-[#19191a] shadow-2xl shadow-slate-950/20 outline-none",
          className,
        )}
        style={
          {
            "--initial-transform": "calc(100% + 0.5rem)",
            ...style,
          } as CSSProperties
        }
        {...props}
      >
        {children}
      </DrawerPrimitive.Content>
    </DrawerPortal>
  );
}

export function DrawerHeader({ className, ...props }: ComponentProps<"div">) {
  return (
    <div
      data-slot="drawer-header"
      className={joinClassNames(
        "flex shrink-0 items-start justify-between gap-4 border-b border-slate-100 px-5 py-5 sm:px-7",
        className,
      )}
      {...props}
    />
  );
}

export function DrawerBody({ className, ...props }: ComponentProps<"div">) {
  return (
    <div
      data-slot="drawer-body"
      className={joinClassNames(
        "min-h-0 flex-1 overflow-y-auto px-5 py-6 sm:px-7",
        className,
      )}
      {...props}
    />
  );
}

export function DrawerTitle({
  className,
  ...props
}: ComponentProps<typeof DrawerPrimitive.Title>) {
  return (
    <DrawerPrimitive.Title
      data-slot="drawer-title"
      className={joinClassNames("text-xl font-semibold", className)}
      {...props}
    />
  );
}

export function DrawerDescription({
  className,
  ...props
}: ComponentProps<typeof DrawerPrimitive.Description>) {
  return (
    <DrawerPrimitive.Description
      data-slot="drawer-description"
      className={joinClassNames("text-sm text-slate-500", className)}
      {...props}
    />
  );
}
