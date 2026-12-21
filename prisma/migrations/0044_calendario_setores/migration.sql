BEGIN;
-- AlterTable
ALTER TABLE "vinculos_funcionarios" ADD COLUMN     "setor_id" UUID;

-- CreateTable
CREATE TABLE "setores" (
    "id" UUID NOT NULL,
    "nome" VARCHAR(120) NOT NULL,
    "ativo" BOOLEAN NOT NULL DEFAULT true,
    "versao" INTEGER NOT NULL DEFAULT 1,
    "atualizado" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "setores_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "eventos_calendario" (
    "id" UUID NOT NULL,
    "autorId" UUID NOT NULL,
    "titulo" VARCHAR(150) NOT NULL,
    "descricao" TEXT NOT NULL,
    "categoria" TEXT NOT NULL,
    "local" TEXT NOT NULL,
    "link" TEXT NOT NULL,
    "inicio" VARCHAR(16) NOT NULL,
    "fim" VARCHAR(16) NOT NULL,
    "diaInteiro" BOOLEAN NOT NULL,
    "todos" BOOLEAN NOT NULL,
    "ufs" TEXT[],
    "setores" UUID[],
    "pessoas" UUID[],
    "detalhes" BOOLEAN NOT NULL,
    "cancelado" BOOLEAN NOT NULL DEFAULT false,
    "versao" INTEGER NOT NULL DEFAULT 1,

    CONSTRAINT "eventos_calendario_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "agendas_usuarios" (
    "usuarioId" UUID NOT NULL,
    "aniversarios" BOOLEAN NOT NULL DEFAULT true,
    "automatico" BOOLEAN NOT NULL DEFAULT false,
    "credencial" TEXT,
    "calendario" TEXT,
    "conta" TEXT,
    "pendente" BOOLEAN NOT NULL DEFAULT false,
    "desconectar" BOOLEAN NOT NULL DEFAULT false,
    "erro" TEXT,
    "ultima" TIMESTAMPTZ(6),
    "tentativa" TIMESTAMPTZ(6),

    CONSTRAINT "agendas_usuarios_pkey" PRIMARY KEY ("usuarioId")
);

-- CreateTable
CREATE TABLE "copias_agenda" (
    "usuarioId" UUID NOT NULL,
    "eventoId" UUID NOT NULL,
    "externo" TEXT NOT NULL,
    "selecionado" BOOLEAN NOT NULL DEFAULT true,
    "versao" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "copias_agenda_pkey" PRIMARY KEY ("usuarioId","eventoId")
);

-- CreateIndex
CREATE UNIQUE INDEX "setores_nome_key" ON "setores"("nome");

-- CreateIndex
CREATE INDEX "eventos_calendario_fim_inicio_idx" ON "eventos_calendario"("fim", "inicio");

-- CreateIndex
CREATE INDEX "vinculos_funcionarios_setor_id_idx" ON "vinculos_funcionarios"("setor_id");

-- AddForeignKey
ALTER TABLE "vinculos_funcionarios" ADD CONSTRAINT "vinculos_funcionarios_setor_id_fkey" FOREIGN KEY ("setor_id") REFERENCES "setores"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "eventos_calendario" ADD CONSTRAINT "eventos_calendario_autorId_fkey" FOREIGN KEY ("autorId") REFERENCES "usuarios"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "agendas_usuarios" ADD CONSTRAINT "agendas_usuarios_usuarioId_fkey" FOREIGN KEY ("usuarioId") REFERENCES "usuarios"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "copias_agenda" ADD CONSTRAINT "copias_agenda_usuarioId_fkey" FOREIGN KEY ("usuarioId") REFERENCES "agendas_usuarios"("usuarioId") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "copias_agenda" ADD CONSTRAINT "copias_agenda_eventoId_fkey" FOREIGN KEY ("eventoId") REFERENCES "eventos_calendario"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE setores ENABLE ROW LEVEL SECURITY;
ALTER TABLE eventos_calendario ENABLE ROW LEVEL SECURITY;
ALTER TABLE agendas_usuarios ENABLE ROW LEVEL SECURITY;
ALTER TABLE copias_agenda ENABLE ROW LEVEL SECURITY;
CREATE UNIQUE INDEX setores_nome_normalizado ON setores (lower(btrim(nome)));
ALTER TABLE eventos_calendario ADD CONSTRAINT intervalo_valido CHECK (fim > inicio OR ("diaInteiro" AND fim = inicio));
INSERT INTO permissoes (id,codigo,descricao) VALUES
(gen_random_uuid(),'rh.setores.visualizar','Visualizar setores'),
(gen_random_uuid(),'rh.setores.criar','Criar setores'),
(gen_random_uuid(),'rh.setores.editar','Editar setores'),
(gen_random_uuid(),'calendario.eventos.criar','Criar eventos'),
(gen_random_uuid(),'calendario.eventos.editar_proprios','Editar eventos próprios'),
(gen_random_uuid(),'calendario.eventos.editar_terceiros','Editar eventos de terceiros'),
(gen_random_uuid(),'calendario.eventos.cancelar_proprios','Cancelar eventos próprios'),
(gen_random_uuid(),'calendario.eventos.cancelar_terceiros','Cancelar eventos de terceiros')
ON CONFLICT (codigo) DO NOTHING;
COMMIT;
