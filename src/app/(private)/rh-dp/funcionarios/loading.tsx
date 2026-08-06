export default function FuncionariosLoading() {
  return (
    <div
      aria-label="Carregando funcionários"
      className="mx-auto w-full max-w-[1400px] animate-pulse space-y-6 px-4 py-6 sm:px-6 lg:px-8"
    >
      <div className="h-20 rounded-2xl bg-slate-200" />
      <div className="h-28 rounded-2xl bg-white" />
      <div className="h-96 rounded-2xl bg-white" />
    </div>
  );
}
