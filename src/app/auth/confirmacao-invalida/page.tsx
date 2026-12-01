export default function InvalidConfirmationPage() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-background px-6">
      <section className="max-w-lg text-center">
        <p className="text-sm font-medium uppercase tracking-[0.18em] text-foreground/55">
          CIFRA OS
        </p>
        <h1 className="mt-3 text-3xl font-semibold tracking-tight text-foreground">
          Não foi possível confirmar o acesso
        </h1>
        <p className="mt-4 text-base leading-7 text-foreground/70">
          Abra o link no mesmo navegador que você usou para se cadastrar. Se o
          problema continuar, procure o setor responsável.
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
