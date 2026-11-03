// Explicit local fixture, never imported by application or production seeds.
import { readFileSync } from "node:fs";
import { parse } from "dotenv";
import { createClient } from "@supabase/supabase-js";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";
import { localDatabaseUrl } from "../src/core/database/environment";

const env = parse(readFileSync(".env.development.local"));
const accounts = parse(readFileSync(".env.docker-accounts.local"));
const connectionString = localDatabaseUrl(env.DIRECT_URL, "dev");
const target = new URL(connectionString);
if (
  target.port !== "55322" ||
  target.pathname !== "/postgres" ||
  env.DATABASE_SCHEMA !== "dev" ||
  env.NEXT_PUBLIC_SUPABASE_URL !== "http://127.0.0.1:55321"
) {
  throw new Error("Fixtures exigem o Docker local do CIFRA e schema dev.");
}
const db = new PrismaClient({
  adapter: new PrismaPg(
    { connectionString, options: "-c search_path=dev" },
    { schema: "dev" },
  ),
});
const auth = createClient(
  env.NEXT_PUBLIC_SUPABASE_URL,
  env.SUPABASE_SECRET_KEY,
  { auth: { persistSession: false, autoRefreshToken: false } },
);
const funcionarioId = "a90e885a-6bb8-4336-9b2f-901b3205be01";

async function identity(email: string, password: string, regular: boolean) {
  if (!email?.endsWith("@cifraengenharia.com.br") || !password)
    throw new Error("Configure as contas locais.");
  // Bound pagination; an existing unrelated identity must never be adopted.
  for (let page = 1; page <= 100; page++) {
    const { data, error } = await auth.auth.admin.listUsers({
      page,
      perPage: 100,
    });
    if (error) throw new Error("Falha ao consultar Auth local.");
    const existing = data.users.find((user) => user.email === email);
    if (existing) {
      if (
        existing.app_metadata.local_fixture !== "cifra-local-v1" ||
        (regular && existing.app_metadata.funcionario_id !== funcionarioId)
      )
        throw new Error("Identidade existente não pertence à fixture.");
      return existing.id;
    }
    if (data.users.length < 100) break;
    if (page === 100) throw new Error("Limite de consulta do Auth local.");
  }
  const { data, error } = await auth.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    app_metadata: {
      local_fixture: "cifra-local-v1",
      ...(regular ? { funcionario_id: funcionarioId } : {}),
    },
  });
  if (error || !data.user)
    throw new Error("Falha ao criar identidade Auth local.");
  return data.user.id;
}

async function main() {
  const check = await db.$queryRaw<
    Array<{ schema: string; database: string }>
  >`SELECT current_schema() AS schema, current_database() AS database`;
  if (check[0]?.schema !== "dev" || check[0]?.database !== "postgres")
    throw new Error("Destino inesperado.");
  const activeAdmin = await db.usuario.findFirst({
    where: { tipoUsuario: "ADMIN", status: "ATIVO" },
  });
  if (activeAdmin && activeAdmin.email !== accounts.LOCAL_ADMIN_EMAIL)
    throw new Error("Já existe outro Admin; fixture não altera sua conta.");
  const adminId = await identity(
    accounts.LOCAL_ADMIN_EMAIL,
    accounts.LOCAL_ADMIN_PASSWORD,
    false,
  );
  const regularId = await identity(
    accounts.LOCAL_REGULAR_EMAIL,
    accounts.LOCAL_REGULAR_PASSWORD,
    true,
  );
  await db.$transaction(async (tx) => {
    for (const [email, authUserId] of [
      [accounts.LOCAL_ADMIN_EMAIL, adminId],
      [accounts.LOCAL_REGULAR_EMAIL, regularId],
    ]) {
      const existing = await tx.usuario.findUnique({ where: { email } });
      if (existing && existing.authUserId !== authUserId)
        throw new Error(
          "Vínculo existente divergente; nenhuma conta será sobrescrita.",
        );
    }
    await tx.funcionario.upsert({
      where: { id: funcionarioId },
      update: {},
      create: {
        id: funcionarioId,
        nome: "Usuário Regular Local (Sintético)",
        cpf: "52998224725",
        cep: "50000000",
        sexo: "MASCULINO",
        possuiDeficiencia: false,
        dataNascimento: new Date("1990-01-01T00:00:00Z"),
      },
    });
    await tx.vinculoFuncionario.upsert({
      where: { codigo: "LOCAL-REGULAR-001" },
      update: {},
      create: {
        codigo: "LOCAL-REGULAR-001",
        funcionarioId,
        dataAdmissao: new Date("2020-01-01T00:00:00Z"),
      },
    });
    await tx.usuario.upsert({
      where: { email: accounts.LOCAL_ADMIN_EMAIL },
      update: {},
      create: {
        email: accounts.LOCAL_ADMIN_EMAIL,
        authUserId: adminId,
        tipoUsuario: "ADMIN",
        status: "ATIVO",
      },
    });
    const existingRegular = await tx.usuario.findUnique({
      where: { email: accounts.LOCAL_REGULAR_EMAIL },
    });
    if (!existingRegular) {
      const perfil = await tx.perfil.findUniqueOrThrow({
        where: { nome: "Consulta Licitações" },
      });
      await tx.usuario.create({
        data: {
          email: accounts.LOCAL_REGULAR_EMAIL,
          authUserId: regularId,
          tipoUsuario: "REGULAR",
          status: "ATIVO",
          funcionarioId,
          perfis: { create: { perfilId: perfil.id } },
        },
      });
    }
  });
  console.log(
    "Contas locais disponíveis. Reexecução preserva senhas, status e perfis existentes.",
  );
}
main()
  .catch(() => {
    console.error(
      "Falha na fixture local. Confira disponibilidade, migrations, seed e conflitos de identidade. Nenhuma credencial foi registrada.",
    );
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
