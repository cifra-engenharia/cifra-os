export function getUsuarioInitials(
  nome: string | null | undefined,
  fallback = "UR",
): string {
  const parts = (nome ?? "").trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) {
    return fallback;
  }

  if (parts.length === 1) {
    return Array.from(parts[0]).slice(0, 2).join("").toUpperCase();
  }

  const first = Array.from(parts[0])[0] ?? "";
  const last = Array.from(parts[parts.length - 1])[0] ?? "";
  const initials = `${first}${last}`.toUpperCase();
  return initials || fallback;
}
