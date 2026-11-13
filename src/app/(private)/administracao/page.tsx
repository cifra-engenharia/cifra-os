import { requireAdminPagePermission } from "@/modules/admin/page-correlation";
import { Suspense } from "react";
import { prisma } from "@/core/database/prisma";
import { QueryPageLoading } from "@/core/query/query-page-state";
import { requirePermissionContext } from "@/modules/auth/authorization/authorization.server";
import { AuthorizationError } from "@/modules/auth/authorization/authorization.errors";
import { createAdminCorrelation } from "@/modules/admin/correlation";
import {
  DashboardContent,
  DashboardUnavailable,
} from "@/modules/admin/dashboard/dashboard-content";
import { PrismaDashboardRepository } from "@/modules/admin/dashboard/dashboard.repository";
import {
  DashboardService,
  type DashboardData,
} from "@/modules/admin/dashboard/dashboard.service";
import { ADMIN_NAVIGATION_PERMISSIONS } from "@/modules/admin/navigation/admin-navigation.permissions";

export default async function AdministracaoPage() {
  await requireAdminPagePermission(
    ADMIN_NAVIGATION_PERMISSIONS.dashboardVisualizar,
    "dashboard.page",
  );

  return (
    <Suspense
      fallback={
        <QueryPageLoading label="Carregando dashboard administrativo" />
      }
    >
      <Dashboard />
    </Suspense>
  );
}

async function Dashboard() {
  const correlation = createAdminCorrelation("dashboard.read");
  let data: DashboardData;
  try {
    const service = new DashboardService(
      new PrismaDashboardRepository(prisma),
      requirePermissionContext,
    );
    data = await service.read();
    correlation.log("completed");
  } catch (error) {
    correlation.failure(error);
    if (error instanceof AuthorizationError) throw error;
    return <DashboardUnavailable />;
  }
  return <DashboardContent data={data} />;
}
