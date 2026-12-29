export const cores: Record<string, string> = {
  Reunião: "bg-blue-100 text-blue-900 border-blue-500",
  Treinamento: "bg-emerald-100 text-emerald-900 border-emerald-500",
  Institucional: "bg-purple-100 text-purple-900 border-purple-500",
  Recesso: "bg-amber-100 text-amber-900 border-amber-500",
  Feriado: "bg-red-100 text-red-900 border-red-500",
  Comunicado: "bg-cyan-100 text-cyan-900 border-cyan-500",
  Aniversário: "bg-pink-100 text-pink-900 border-pink-500",
};
export const dataBR = (d: string) =>
  d.slice(0, 10).split("-").reverse().join("/");

export const marcador = (categoria: string) =>
  "inline-block size-2 shrink-0 rounded-full border-4 " + cores[categoria];
