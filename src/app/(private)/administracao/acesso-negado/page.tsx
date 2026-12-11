import type { Metadata } from "next";
import Link from "next/link";

import { PageContainer } from "@/core/layout/page-container";

export const metadata: Metadata = { title: "Acesso negado | CIFRA OS" };

export default function AcessoNegadoPage() {
  return (
    <PageContainer>
      <div className="max-w-xl space-y-4 rounded-2xl border border-border bg-surface p-6">
        <h1 className="text-2xl font-semibold text-foreground">
          Acesso negado
        </h1>
        <p className="text-secondary">
          Você não tem permissão para acessar esta página. Se precisar desse
          acesso, procure o administrador do sistema.
        </p>
        <Link
          href="/portais"
          className="inline-flex min-h-12 items-center justify-center rounded-xl bg-accent px-4 py-2 text-sm font-semibold text-accent-contrast hover:bg-accent-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
        >
          Voltar para Portais
        </Link>
      </div>
    </PageContainer>
  );
}
