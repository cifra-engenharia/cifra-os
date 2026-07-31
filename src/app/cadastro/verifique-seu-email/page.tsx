import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Verifique seu e-mail | CIFRA OS",
};

export default function VerifiqueSeuEmailPage() {
  return (
    <main className="flex min-h-[100dvh] items-center justify-center bg-[#f4f5f7] px-5 py-10 text-slate-950 dark:bg-[#111418] dark:text-slate-100">
      <section className="w-full max-w-xl rounded-2xl border border-slate-200 bg-white p-8 shadow-[0_24px_70px_rgba(31,41,55,0.10)] sm:p-12 dark:border-slate-800 dark:bg-[#171b20] dark:shadow-[0_24px_70px_rgba(0,0,0,0.32)]">
        <p className="text-sm font-semibold tracking-[0.12em] text-amber-700 dark:text-amber-300">
          CIFRA OS
        </p>
        <h1 className="mt-6 text-3xl font-semibold tracking-tight">
          Verifique seu e-mail
        </h1>
        <p className="mt-4 text-base leading-7 text-slate-600 dark:text-slate-300">
          Seu cadastro foi recebido e enviamos uma mensagem de confirmação para
          o e-mail corporativo informado.
        </p>
        <p className="mt-3 text-base leading-7 text-slate-600 dark:text-slate-300">
          Verifique também a caixa de spam. O acesso ao ERP será solicitado
          depois que o endereço for confirmado.
        </p>
        <Link
          href="/login"
          className="mt-8 inline-flex h-12 w-full items-center justify-center whitespace-nowrap rounded-xl bg-amber-400 px-5 text-sm font-bold text-slate-950 transition hover:bg-amber-300 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-amber-500/30 active:translate-y-px sm:w-auto"
        >
          Voltar ao login
        </Link>
      </section>
    </main>
  );
}
