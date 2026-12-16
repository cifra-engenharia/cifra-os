"use client";

import { LoadingLabel } from "@/components/ui/loading-indicator";
import { useActionState, useState } from "react";
import { Button } from "@/components/ui/button";
import { AccessContextField } from "../incorporacao/incorporacao.client";
import { EstadoLotacaoSelect } from "./estado-lotacao-select";
import { informarLotacao } from "./informar-lotacao.action";

export function InformarLotacaoForm() {
  const [uf, setUf] = useState("");
  const [erro, action, enviando] = useActionState(informarLotacao, null);

  return (
    <form action={action} className="grid gap-5">
      <AccessContextField />
      <h1 className="text-3xl font-semibold tracking-tight">Informe seu estado de lotação</h1>
      <EstadoLotacaoSelect value={uf} onChange={setUf} error={erro ?? undefined} />
      <Button type="submit" disabled={!uf || enviando}>
        {enviando ? <LoadingLabel>Salvando...</LoadingLabel> : "Continuar"}
      </Button>
    </form>
  );
}
