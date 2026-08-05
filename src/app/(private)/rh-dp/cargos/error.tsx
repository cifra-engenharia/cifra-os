"use client";

export default function CargosError({ reset }: { reset(): void }) {
  return (
    <div className="grid min-h-80 place-items-center px-6 text-center">
      <div>
        <h1 className="text-xl font-semibold text-[#19191a]">
          Não foi possível carregar os cargos
        </h1>
        <p className="mt-2 text-sm text-slate-500">
          Tente novamente. Se o problema continuar, procure o setor responsável.
        </p>
        <button
          type="button"
          onClick={reset}
          className="mt-5 h-10 cursor-pointer rounded-xl bg-amber-400 px-5 text-sm font-bold text-slate-950 hover:bg-amber-300"
        >
          Tentar novamente
        </button>
      </div>
    </div>
  );
}
