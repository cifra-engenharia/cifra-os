import "server-only";
import { prisma } from "@/core/database/prisma";
import { requireAllPermissions } from "@/modules/auth/authorization/authorization.server";
import { ReenvioService } from "./reenvios.service";
import { PrismaReenvioRepository } from "./reenvios.repository";
import { REENVIO_PERMISSION } from "./reenvios.schemas";
export const authorizeReenvios = () =>
  requireAllPermissions(["admin.dashboard.visualizar", REENVIO_PERMISSION]);
export const createReenvioRuntime = () =>
  new ReenvioService(new PrismaReenvioRepository(prisma), authorizeReenvios);
