import Link from "next/link";
import { buttonClassName } from "@/components/ui/button";
import { PageContainer } from "@/core/layout/page-container";

export default function CatalogoPortaisNaoEncontrado() {
  return (
    <PageContainer>
      <h1 className="text-2xl font-semibold">Página não encontrada</h1>
      <Link href="/portais" className={buttonClassName("outline")}>
        Voltar para Portais
      </Link>
    </PageContainer>
  );
}
