"use client";

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { estadosLotacao, ufsLotacao } from "@/core/lotacao/estados";

export function EstadoLotacaoSelect({
  value,
  onChange,
  error,
}: {
  value: string;
  onChange: (value: string) => void;
  error?: string;
}) {
  return (
    <div className="grid gap-2">
      <label htmlFor="ufLotacao" className="text-sm font-semibold text-secondary">
        Estado de lotação
      </label>
      <Select name="ufLotacao" value={value} onValueChange={onChange} required>
        <SelectTrigger
          id="ufLotacao"
          aria-invalid={Boolean(error)}
          aria-describedby={error ? "ufLotacao-error" : undefined}
          className="aria-invalid:border-danger"
        >
          <SelectValue placeholder="Selecione seu estado" />
        </SelectTrigger>
        <SelectContent>
          {ufsLotacao.map((uf) => (
            <SelectItem key={uf} value={uf}>{estadosLotacao[uf].nome}</SelectItem>
          ))}
        </SelectContent>
      </Select>
      {error && (
        <p id="ufLotacao-error" role="alert" className="text-sm font-medium text-danger-foreground">
          {error}
        </p>
      )}
    </div>
  );
}
