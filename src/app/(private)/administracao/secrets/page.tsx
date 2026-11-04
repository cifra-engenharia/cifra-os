import { requireAdminPagePermission } from "@/modules/admin/page-correlation";
import Link from "next/link";
import { IconKey, IconChevronRight } from "@tabler/icons-react";
import { PageContainer } from "@/core/layout/page-container";
import { Badge } from "@/components/ui/badge";

export const metadata = { title: "Secrets | CIFRA OS" };
export default async function SecretsPage() {
  await requireAdminPagePermission("admin.secrets.gerenciar", "secrets.page");
  return (
    <PageContainer>
      <header>
        <h1 className="text-2xl font-semibold tracking-tight">Secrets</h1>
        <p className="mt-2 text-sm text-secondary">
          Credenciais disponíveis para gerenciar as integrações do sistema.
        </p>
      </header>
      <Link
        href="/administracao/secrets/smtp"
        className="group flex max-w-3xl items-center gap-4 rounded-2xl border border-border bg-surface p-5 transition-colors hover:border-accent-border focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus sm:p-6"
      >
        <span className="grid size-12 shrink-0 place-items-center rounded-xl bg-accent-soft text-accent-foreground">
          <IconKey size={24} aria-hidden="true" />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-3">
            <h2 className="font-semibold">Senha SMTP</h2>
            <Badge>E-mail</Badge>
          </div>
          <p className="mt-2 text-sm leading-6 text-secondary">
            Valide, substitua e ative a senha usada no envio de notificações.
          </p>
        </div>
        <IconChevronRight
          size={20}
          className="shrink-0 text-muted group-hover:text-accent-foreground"
          aria-hidden="true"
        />
      </Link>
    </PageContainer>
  );
}
