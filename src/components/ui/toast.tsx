"use client";

import {
  IconAlertTriangle,
  IconCircleCheck,
  IconCircleX,
  IconInfoCircle,
  IconX,
  type Icon,
} from "@tabler/icons-react";
import { Toast } from "@base-ui/react/toast";

type ToastVariant = "success" | "error" | "warning" | "info";

type ToastOptions = {
  id?: string;
  title?: string;
  timeout?: number;
};

const toastManager = Toast.createToastManager();

const toastDefaults: Record<
  ToastVariant,
  { title: string; priority: "low" | "high" }
> = {
  success: { title: "Sucesso", priority: "low" },
  error: { title: "Erro", priority: "high" },
  warning: { title: "Atenção", priority: "high" },
  info: { title: "Informação", priority: "low" },
};

function addToast(
  type: ToastVariant,
  description: string,
  options: ToastOptions = {},
) {
  const defaults = toastDefaults[type];
  return toastManager.add({
    id: options.id,
    type,
    title: options.title ?? defaults.title,
    description,
    priority: defaults.priority,
    timeout: options.timeout,
  });
}

export const toast = {
  success: (description: string, options?: ToastOptions) =>
    addToast("success", description, options),
  error: (description: string, options?: ToastOptions) =>
    addToast("error", description, options),
  warning: (description: string, options?: ToastOptions) =>
    addToast("warning", description, options),
  info: (description: string, options?: ToastOptions) =>
    addToast("info", description, options),
  dismiss: (id?: string) => toastManager.close(id),
};

export function Toaster() {
  return (
    <Toast.Provider toastManager={toastManager} limit={3} timeout={5_000}>
      <Toast.Portal>
        <Toast.Viewport
          aria-label="Notificações"
          className="pointer-events-none fixed right-4 top-4 z-[200] flex w-[calc(100%-2rem)] max-w-sm flex-col gap-2 outline-none sm:right-6 sm:top-6"
        >
          <ToastList />
        </Toast.Viewport>
      </Toast.Portal>
    </Toast.Provider>
  );
}

function ToastList() {
  const { toasts } = Toast.useToastManager();

  return toasts.map((item) => {
    const variant = isToastVariant(item.type) ? item.type : "info";
    const presentation = toastPresentation[variant];
    const StatusIcon = presentation.icon;

    return (
      <Toast.Root
        key={item.id}
        toast={item}
        data-slot="toast"
        data-type={variant}
        swipeDirection="right"
        className="pointer-events-auto relative flex w-full items-start gap-3 overflow-hidden rounded-xl border border-border bg-surface p-4 pr-12 text-foreground shadow-lg shadow-slate-950/10 outline-none transition-[opacity,transform] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] data-[ending-style]:translate-x-2 data-[ending-style]:opacity-0 data-[limited]:hidden data-[starting-style]:translate-y-2 data-[starting-style]:opacity-0 motion-reduce:transition-none"
      >
        <span
          aria-hidden="true"
          className={`mt-0.5 grid size-8 shrink-0 place-items-center rounded-full ${presentation.iconClassName}`}
        >
          <StatusIcon size={18} stroke={2} />
        </span>
        <Toast.Content className="min-w-0 flex-1">
          <Toast.Title className="text-sm font-semibold leading-5" />
          <Toast.Description className="mt-0.5 text-sm leading-5 text-secondary" />
        </Toast.Content>
        <Toast.Close
          aria-label="Fechar notificação"
          className="absolute right-2.5 top-2.5 grid size-8 cursor-pointer place-items-center rounded-lg text-muted transition-colors hover:bg-surface-strong hover:text-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
        >
          <IconX aria-hidden="true" size={17} />
        </Toast.Close>
      </Toast.Root>
    );
  });
}

const toastPresentation: Record<
  ToastVariant,
  { icon: Icon; iconClassName: string }
> = {
  success: {
    icon: IconCircleCheck,
    iconClassName: "bg-success-soft text-success-foreground",
  },
  error: {
    icon: IconCircleX,
    iconClassName: "bg-danger-soft text-danger-foreground",
  },
  warning: {
    icon: IconAlertTriangle,
    iconClassName: "bg-accent-soft text-accent-foreground",
  },
  info: {
    icon: IconInfoCircle,
    iconClassName: "bg-info-soft text-info-foreground",
  },
};

function isToastVariant(type: string | undefined): type is ToastVariant {
  return (
    type === "success" ||
    type === "error" ||
    type === "warning" ||
    type === "info"
  );
}
