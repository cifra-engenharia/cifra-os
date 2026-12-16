"use client";
import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import { getUsuarioInitials } from "@/core/user/usuario-foto";
import { fetchWithAccessContext } from "@/modules/auth/incorporacao/fetch-with-access-context";
const sizes = {
  sm: "size-8 text-xs",
  md: "size-10 text-xs",
  lg: "size-14 text-base",
};
function carregarFoto(id: string) {
  const controller = new AbortController();
  const blob = fetchWithAccessContext(
    "/api/usuarios/" + encodeURIComponent(id) + "/foto",
    { signal: controller.signal, cache: "no-store" },
  )
    .then(async (response) => {
      if (!response.ok) return null;
      const imagem = await response.blob();
      return ["image/jpeg", "image/png"].includes(imagem.type) ? imagem : null;
    })
    .catch(() => null);
  return { controller, blob, usos: 0 };
}

type Fotos = Map<string, ReturnType<typeof carregarFoto>>;
const FotosContext = createContext<Fotos | null>(null);

// Compartilha apenas entre avatares montados no mesmo grupo, inclusive em portais.
export function GrupoAvatares({ children }: { children: ReactNode }) {
  const [fotos] = useState<Fotos>(() => new Map());
  return <FotosContext value={fotos}>{children}</FotosContext>;
}

function Foto({ id }: { id: string }) {
  const fotos = useContext(FotosContext);
  const [src, setSrc] = useState("");
  useEffect(() => {
    const foto = fotos?.get(id) ?? carregarFoto(id);
    fotos?.set(id, foto);
    foto.usos++;
    let ativo = true;
    let url = "";
    void foto.blob.then((blob) => {
      if (!ativo || !blob) return;
      url = URL.createObjectURL(blob);
      setSrc(url);
    });
    return () => {
      ativo = false;
      if (--foto.usos === 0) {
        fotos?.delete(id);
        foto.controller.abort();
      }
      if (url) URL.revokeObjectURL(url);
    };
  }, [id, fotos]);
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
