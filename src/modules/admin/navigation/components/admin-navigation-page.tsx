import { IconShieldLock } from "@tabler/icons-react";

import { PageContainer } from "@/core/layout/page-container";

type AdminNavigationPageProps = {
  title: string;
  description: string;
};

export function AdminNavigationPage({
  title,
  description,
}: AdminNavigationPageProps) {
  return (
    <PageContainer>
      <section aria-labelledby="admin-navigation-title" className="max-w-3xl">
        <div className="flex size-11 items-center justify-center rounded-xl bg-accent-soft text-accent-foreground">
          <IconShieldLock aria-hidden="true" size={22} stroke={1.8} />
        </div>
        <h1
          id="admin-navigation-title"
          className="mt-5 text-2xl font-semibold tracking-tight text-foreground"
        >
          {title}
        </h1>
        <p className="mt-2 text-sm leading-6 text-secondary">{description}</p>
      </section>
    </PageContainer>
  );
}
