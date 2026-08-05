export default function CargosLoading() {
  return (
    <div
      aria-label="Carregando cargos"
      className="mx-auto w-full max-w-7xl animate-pulse space-y-6 px-4 py-6 sm:px-6 lg:px-8"
    >
      <div className="h-20 rounded-2xl bg-slate-200" />
      <div className="h-20 rounded-2xl bg-white" />
      <div className="h-80 rounded-2xl bg-white" />
    </div>
  );
}
