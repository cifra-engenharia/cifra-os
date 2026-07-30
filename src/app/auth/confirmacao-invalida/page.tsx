export default function InvalidConfirmationPage() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-background px-6">
      <section className="max-w-lg text-center">
        <p className="text-sm font-medium uppercase tracking-[0.18em] text-foreground/55">
          ERP CIFRA
        </p>
        <h1 className="mt-3 text-3xl font-semibold tracking-tight text-foreground">
          Não foi possível confirmar o acesso
        </h1>
        <p className="mt-4 text-base leading-7 text-foreground/70">
          O link de confirmação não pôde ser validado. Volte ao login para
          continuar.
        </p>
        <a
          className="mt-7 inline-flex rounded-md bg-foreground px-5 py-3 text-sm font-medium text-background"
          href="/login"
        >
          Voltar ao login
        </a>
      </section>
    </main>
  );
}
