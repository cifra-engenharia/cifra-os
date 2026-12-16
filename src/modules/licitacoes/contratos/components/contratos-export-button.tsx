"use client";

import { LoadingLabel } from "@/components/ui/loading-indicator";
import { fetchWithAccessContext } from "@/modules/auth/incorporacao/fetch-with-access-context";

import { useState } from "react";

import { IconDownload } from "@tabler/icons-react";

import { toast } from "@/components/ui/toast";

import { contratoExportUrl } from "../contratos.queries";
import type { ContratoListInput } from "../contratos.schemas";

export function ContratosExportButton({
  filters,
}: {
  filters: ContratoListInput;
}) {
  const [isExporting, setIsExporting] = useState(false);

  const exportCsv = async () => {
    setIsExporting(true);
    try {
      const response = await fetchWithAccessContext(contratoExportUrl(filters));
      if (!response.ok) {
        const data = (await response.json().catch(() => null)) as {
          mensagem?: string;
        } | null;
        throw new Error(
          data?.mensagem ?? "Não foi possível exportar os contratos.",
        );
      }

      const url = URL.createObjectURL(await response.blob());
      const link = document.createElement("a");
      link.href = url;
      link.download = filenameFrom(response.headers.get("content-disposition"));
      document.body.append(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
      toast.success("CSV exportado com sucesso.");
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : "Não foi possível exportar os contratos.",
      );
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <button
      type="button"
      onClick={() => void exportCsv()}
      disabled={isExporting}
      className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-xl border border-border-strong px-4 text-sm font-semibold text-secondary hover:bg-surface-muted disabled:cursor-not-allowed disabled:opacity-60"
    >
      <IconDownload aria-hidden="true" size={17} />
      {isExporting ? <LoadingLabel>Exportando...</LoadingLabel> : "Exportar CSV"}
    </button>
  );
}

function filenameFrom(contentDisposition: string | null): string {
  return (
    contentDisposition?.match(/filename="([^"]+)"/)?.[1] ?? "contratos.csv"
  );
}
