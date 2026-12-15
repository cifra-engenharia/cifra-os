"use client";
import { useEffect, useState } from "react";
import { getUsuarioInitials } from "@/core/user/usuario-foto";
import { fetchWithAccessContext } from "@/modules/auth/incorporacao/fetch-with-access-context";
const sizes = {
  sm: "size-8 text-xs",
  md: "size-10 text-xs",
  lg: "size-14 text-base",
};
function Foto({ id }: { id: string }) {
  const [src, setSrc] = useState("");
  useEffect(() => {
    const controller = new AbortController();
    let url = "";
    void fetchWithAccessContext(
      "/api/usuarios/" + encodeURIComponent(id) + "/foto",
      { signal: controller.signal, cache: "no-store" },
    )
      .then(async (response) => {
        if (!response.ok) return;
        const blob = await response.blob();
        if (
          controller.signal.aborted ||
          !["image/jpeg", "image/png"].includes(blob.type)
        )
          return;
        url = URL.createObjectURL(blob);
        setSrc(url);
      })
      .catch(() => {});
    return () => {
      controller.abort();
      if (url) URL.revokeObjectURL(url);
    };
  }, [id]);
  return src ? (
    // A URL temporária existe apenas neste navegador.
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={src}
      alt=""
      onError={() => setSrc("")}
      className="absolute inset-0 size-full rounded-full bg-surface-muted object-cover"
    />
  ) : null;
}
export function UsuarioAvatar({
  fotoId,
  nome,
  fallback = "UR",
  size = "md",
  className = "",
}: {
  fotoId?: string | null;
  nome?: string | null;
  fallback?: string;
  size?: keyof typeof sizes;
  className?: string;
}) {
  return (
    <span
      data-slot="avatar"
      className={`relative inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-accent-soft font-bold text-accent-foreground ${sizes[size]} ${className}`}
    >
      <span data-slot="avatar-fallback" aria-hidden="true">
        {getUsuarioInitials(nome, fallback)}
      </span>
      {fotoId ? <Foto key={fotoId} id={fotoId} /> : null}
    </span>
  );
}
