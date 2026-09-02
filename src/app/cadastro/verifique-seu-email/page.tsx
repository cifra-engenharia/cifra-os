import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Verifique seu e-mail | CIFRA OS",
};

export default function VerifiqueSeuEmailPage() {
  return (
    <main className="flex min-h-[100dvh] items-center justify-center bg-background px-5 py-10 text-foreground">
      <section className="w-full max-w-xl rounded-2xl border border-border bg-surface p-8 shadow-[0_24px_70px_rgba(31,41,55,0.10)] sm:p-12 dark:shadow-[0_24px_70px_rgba(0,0,0,0.32)]">
        <p className="text-sm font-semibold tracking-[0.12em] text-accent-foreground">
          CIFRA OS
        </p>
        <h1 className="mt-6 text-3xl font-semibold tracking-tight">
          Verifique seu e-mail
        </h1>
        <p className="mt-4 text-base leading-7 text-secondary">
          Seu cadastro foi recebido e enviamos uma mensagem de confirmação para
          o e-mail corporativo informado.
        </p>
        <p className="mt-3 text-base leading-7 text-secondary">
          Verifique também a caixa de spam. O acesso ao ERP será solicitado
          depois que o endereço for confirmado.
        </p>
        <Link
          href="/login"
          className="mt-8 inline-flex h-12 w-full items-center justify-center whitespace-nowrap rounded-xl bg-accent px-5 text-sm font-bold text-accent-contrast transition hover:bg-accent-hover focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-focus/40 active:translate-y-px sm:w-auto"
        >
          Voltar ao login
        </Link>
      </section>
    </main>
  );
}
