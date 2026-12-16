"use client";

import { useLayoutEffect, useRef } from "react";
import { usePathname } from "next/navigation";

import styles from "./entrada-cifra.module.css";

export function EntradaCifra() {
  const path = usePathname();
  const previous = useRef(path);
  const dialog = useRef<HTMLDialogElement>(null);

  useLayoutEffect(() => {
    const from = previous.current;
    previous.current = path;
    const overlay = dialog.current;
    if (
      !overlay ||
      from !== "/login" ||
      path !== "/" ||
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    )
      return;

    overlay.showModal();
    // Libera a página mesmo se o navegador interromper a animação.
    const timeout = window.setTimeout(() => overlay.close(), 3000);
    return () => {
      window.clearTimeout(timeout);
      overlay.close();
    };
  }, [path]);

  return (
    <dialog
      ref={dialog}
      className={styles.entrada}
      aria-label="CIFRA 25 anos. Pressione Esc para pular."
      onClick={(event) => event.currentTarget.close()}
      onAnimationEnd={(event) => {
        if (event.target === event.currentTarget) event.currentTarget.close();
      }}
    >
      <div className={styles.marca} aria-hidden="true">
        <span className={styles.curva} />
        <span className={styles.numero} />
        <span className={styles.tracos} />
        <span className={styles.anos} />
        <span className={styles.ponto} />
      </div>
      <div className={styles.superior} />
      <div className={styles.inferior} />
    </dialog>
  );
}
