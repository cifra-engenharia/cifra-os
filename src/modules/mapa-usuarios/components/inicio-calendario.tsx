"use client";

import { useContext, useEffect, useState, type ReactNode } from "react";
import { NomePerfil } from "@/core/layout/nome-perfil";
import { calendario } from "../calendario";
import { Proximos } from "@/modules/calendario/proximos";
import { Aniversariantes } from "./aniversariantes";

export function InicioCalendario({
  inicial,
  filtros,
  children,
}: {
  inicial: Date;
  filtros: ReactNode;
  children: ReactNode;
}) {
  const nome = useContext(NomePerfil);
  const [agora, setAgora] = useState(inicial);
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    function atualizar() {
      clearTimeout(timer);
      const data = new Date();
      setAgora(data);
      timer = setTimeout(atualizar, 60000 - (data.getTime() % 60000));
    }
    atualizar();
    document.addEventListener("visibilitychange", atualizar);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", atualizar);
    };
  }, []);
  const { dia, mes, saudacao, data } = calendario(agora, nome);
  return (
    <div className="space-y-4 px-4 pt-5 sm:px-6 lg:px-8">
      <header>
        <h1 className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
          {saudacao}
        </h1>
        <p className="mt-1 text-sm text-secondary">{data}</p>
      </header>
      {filtros}
      <div className="grid min-w-0 gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(310px,1fr)]">
        {children}
        <div className="grid min-w-0 grid-cols-1 gap-4 lg:grid-rows-[auto_1fr]">
          <Aniversariantes dia={dia} mesAtual={mes} />
          <Proximos />
        </div>
      </div>
    </div>
  );
}
