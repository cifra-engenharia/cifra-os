import "server-only";

import { prisma } from "@/core/database/prisma";

import { PrismaClienteRepository } from "./clientes.repository";
import { ClienteService } from "./clientes.service";

export function createClienteRuntime() {
  return {
    clientes: new ClienteService(new PrismaClienteRepository(prisma)),
  };
}
