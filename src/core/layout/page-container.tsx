import type { ComponentPropsWithoutRef } from "react";

const PAGE_CONTAINER_CLASSES =
  "mx-auto w-full max-w-[1400px] space-y-6 px-4 py-6 sm:px-6 lg:px-8";

function joinClassNames(...classes: Array<string | undefined>) {
  return classes.filter(Boolean).join(" ");
}

export function PageContainer({
  className,
  ...props
}: ComponentPropsWithoutRef<"div">) {
  return (
    <div
      data-slot="page-container"
      className={joinClassNames(PAGE_CONTAINER_CLASSES, className)}
      {...props}
    />
  );
}
