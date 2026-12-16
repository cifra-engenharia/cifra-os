import styles from "./loading-indicator.module.css";

/** A legenda ou o controle que contém a órbita fornece o nome acessível. */
export function LoadingOrbit({ compact = false }: { compact?: boolean }) {
  return (
    <span aria-hidden="true" className={compact ? styles.compact : styles.orbit}>
      <span className={styles.trail} />
    </span>
  );
}

export function LoadingLabel({ children }: { children: string }) {
  return (
    <span className="inline-flex items-center justify-center gap-2 align-middle">
      <LoadingOrbit compact />
      {children}
    </span>
  );
}

export function LoadingIndicator({
  label,
  hideLabel = false,
  className = "",
}: {
  label: string;
  hideLabel?: boolean;
  className?: string;
}) {
  return (
    <div
      role="status"
      aria-label={label}
      className={`flex flex-col items-center justify-center gap-3 py-4 text-center text-sm text-secondary ${className}`}
    >
      <LoadingOrbit />
      <span className={hideLabel ? "sr-only" : undefined}>{label}</span>
    </div>
  );
}
