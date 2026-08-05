import "server-only";

import { prisma } from "@/core/database/prisma";

import { PrismaCargoRepository } from "./cargos.repository";
import { CargoService } from "./cargos.service";

export function createCargoRuntime() {
  return {
    cargos: new CargoService(new PrismaCargoRepository(prisma)),
  };
}
