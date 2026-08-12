"use client";

import { PageContainer } from "@/core/layout/page-container";

export function QueryPageLoading({ label }: { label: string }) {
  return (
    <PageContainer aria-label={label} className="animate-pulse">
      <div className="h-20 rounded-2xl bg-slate-200" />
      <div className="h-24 rounded-2xl bg-white" />
      <div className="h-80 rounded-2xl bg-white" />
    </PageContainer>
  );
}

export function QueryPageError({
  message,
  retry,
}: {
  message: string;
  retry(): void;
}) {
  return (
    <PageContainer>
      <div className="grid min-h-80 place-items-center text-center">
        <div>
          <h1 className="text-xl font-semibold text-slate-900">
            Não foi possível carregar esta página
          </h1>
          <p className="mt-2 text-sm text-slate-600">{message}</p>
          <button
            type="button"
            onClick={retry}
            className="mt-5 h-10 cursor-pointer rounded-xl bg-amber-400 px-5 text-sm font-bold text-slate-950 hover:bg-amber-300"
          >
            Tentar novamente
          </button>
        </div>
      </div>
    </PageContainer>
  );
}
