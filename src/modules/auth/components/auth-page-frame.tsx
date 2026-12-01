import type { ReactNode } from "react";

type AuthPageFrameProps = {
  children: ReactNode;
  description: string;
  introduction?: string;
  footnote?: string;
};

export function AuthPageFrame({
  children,
  description,
  introduction,
  footnote,
}: AuthPageFrameProps) {
  return (
    <main className="min-h-dvh bg-surface text-foreground lg:grid lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
      <header className="relative isolate bg-inverse px-6 py-6 text-inverse-foreground sm:px-10 lg:px-[clamp(2.5rem,5vw,5rem)] lg:py-12 dark:bg-surface-muted dark:text-foreground">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 bottom-0 -z-10 hidden aspect-[3/2] bg-[url('/images/auth-technical-panel.webp')] bg-[length:135%_auto] bg-right-bottom bg-no-repeat mask-[linear-gradient(transparent,black_55%)] lg:block"
        />
        <div className="mx-auto max-w-md lg:mx-0">
          <p className="text-xl font-bold tracking-tight lg:text-3xl">
            CIFRA OS
          </p>
          <div className="mt-3 max-w-sm lg:mt-[clamp(3rem,10vh,7rem)]">
            {introduction ? (
              <p className="hidden text-3xl font-semibold leading-tight tracking-tight lg:block xl:text-4xl">
                {introduction}
              </p>
            ) : null}
            <p className="text-sm leading-relaxed lg:mt-4 lg:text-base lg:only:mt-0 lg:only:text-2xl">
              {description}
            </p>
            {footnote ? (
              <p className="mt-6 hidden border-s-2 border-accent ps-4 text-sm leading-relaxed lg:block">
                {footnote}
              </p>
            ) : null}
          </div>
        </div>
      </header>

      <div className="min-w-0 px-6 py-9 sm:px-10 lg:grid lg:place-items-center lg:px-12 lg:py-16">
        <div className="mx-auto w-full max-w-md">{children}</div>
      </div>
    </main>
  );
}
