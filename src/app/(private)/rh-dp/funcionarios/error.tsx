"use client";

export default function FuncionariosError({ reset }: { reset(): void }) {
  return (
    <div className="grid min-h-80 place-items-center px-6 text-center">
      <div>
        <h1 className="text-xl font-semibold text-foreground">
          Não foi possível carregar os funcionários
        </h1>
        <p className="mt-2 text-sm text-muted">
          Tente novamente. Se o problema continuar, procure o setor responsável.
        </p>
        <button
          type="button"
          onClick={reset}
          className="mt-5 h-10 cursor-pointer rounded-xl bg-accent px-5 text-sm font-bold text-accent-contrast hover:bg-accent-hover active:translate-y-px"
        >
          Tentar novamente
        </button>
      </div>
    </div>
  );
}
