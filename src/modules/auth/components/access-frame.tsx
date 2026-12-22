import Image from "next/image";
import type { ReactNode } from "react";
import { InstitutionalCarousel } from "./institutional-carousel";
import styles from "./access.module.css";

export function AccessFrame({ children }: { children: ReactNode }) {
  return (
    <main className={styles.page}>
      <div className="mx-auto grid w-full max-w-[1440px] items-center gap-10 lg:grid-cols-[minmax(0,1fr)_minmax(26rem,39%)] lg:gap-[6vw]">
        <div className={styles.card}>
          <div className="flex items-center gap-3">
            <Image
              src="/images/cifra-oficial.svg"
              width={43}
              height={50}
              alt=""
            />
            <div className="flex flex-col font-bold">
              <span className="text-2xl leading-7">CIFRA</span>
              <span className="text-[0.59rem] tracking-[0.18em]">
                ENGENHARIA
              </span>
            </div>
          </div>
          <div className="my-auto pt-7">{children}</div>
        </div>
        <InstitutionalCarousel />
      </div>
    </main>
  );
}
