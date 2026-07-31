import { requirePrivateRouteAccess } from "@/modules/auth/session/private-route.server";

import { HomeContent } from "./home-content";

export default async function Home() {
  await requirePrivateRouteAccess();

  return <HomeContent />;
}
