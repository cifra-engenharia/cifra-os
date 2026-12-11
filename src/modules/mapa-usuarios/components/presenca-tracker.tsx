"use client";

import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { useQueryClient } from "@tanstack/react-query";

import { mapaUsuariosQueryKeys } from "../mapa-usuarios.queries";
import type { StatusLocalizacao } from "../mapa-usuarios.schemas";

const HEARTBEAT_INTERVAL_MS = 35_000;
const MIN_LOCATION_SEND_GAP_MS = 10_000;

type LocalizacaoAtual = {
  latitude: number;
  longitude: number;
  precisaoMetros: number;
};

type PresencaClientContextValue = {
  localizacaoStatus: StatusLocalizacao;
  solicitarLocalizacaoNovamente: () => void;
};

const PresencaClientContext = createContext<PresencaClientContextValue>({
  localizacaoStatus: "NAO_OBTIDA",
  solicitarLocalizacaoNovamente: () => {},
});

export function usePresencaLocalizacao() {
  return useContext(PresencaClientContext);
}

async function enviarPresenca(payload: Record<string, unknown>): Promise<boolean> {
  try {
    const response = await fetch("/api/presenca", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      cache: "no-store",
      keepalive: payload.tipo === "offline",
      body: JSON.stringify(payload),
    });
    return response.ok;
  } catch {
    return false;
  }
}

export function PresencaProvider({
  disabled = false,
  children,
}: {
  disabled?: boolean;
  children: ReactNode;
}) {
  const queryClient = useQueryClient();
  const [localizacaoStatus, setLocalizacaoStatus] =
    useState<StatusLocalizacao>("NAO_OBTIDA");
  const coordsRef = useRef<LocalizacaoAtual | null>(null);
  const statusRef = useRef<StatusLocalizacao>("NAO_OBTIDA");
  const lastLocationSentAtRef = useRef<number>(0);
  const hasInvalidatedFirstLocationRef = useRef(false);
  const [retryToken, setRetryToken] = useState(0);

  useEffect(() => {
    if (disabled || typeof window === "undefined") return;

    let cancelled = false;
    let watchId: number | null = null;

    const sendHeartbeat = async (force = false) => {
      if (cancelled) return;
      if (!force && document.visibilityState === "hidden") return;

      const coords = coordsRef.current;
      const status = statusRef.current;
      const payload =
        coords && status === "DISPONIVEL"
          ? {
              tipo: "heartbeat",
              localizacaoStatus: "DISPONIVEL",
              latitude: coords.latitude,
              longitude: coords.longitude,
              precisaoMetros: coords.precisaoMetros,
            }
          : {
              tipo: "heartbeat",
              localizacaoStatus: status,
            };

      const ok = await enviarPresenca(payload);
      if (ok && coords && !hasInvalidatedFirstLocationRef.current) {
        hasInvalidatedFirstLocationRef.current = true;
        void queryClient.invalidateQueries({
          queryKey: mapaUsuariosQueryKeys.all,
        });
      }
    };

    const handlePosition = (position: GeolocationPosition) => {
      if (cancelled) return;
      const { latitude, longitude, accuracy } = position.coords;
      if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) return;

      coordsRef.current = {
        latitude,
        longitude,
        precisaoMetros: Number.isFinite(accuracy) ? accuracy : 0,
      };
      statusRef.current = "DISPONIVEL";
      setLocalizacaoStatus("DISPONIVEL");

      const now = Date.now();
      if (now - lastLocationSentAtRef.current >= MIN_LOCATION_SEND_GAP_MS) {
        lastLocationSentAtRef.current = now;
        void sendHeartbeat(true);
      }
    };

    const handleGeoError = (error: GeolocationPositionError) => {
      if (cancelled) return;
      const nextStatus: StatusLocalizacao =
        error.code === 1 ? "PERMISSAO_NEGADA" : "INDISPONIVEL";
      statusRef.current = nextStatus;
      setLocalizacaoStatus(nextStatus);
      void sendHeartbeat(true);
    };

    // Envia heartbeat imediato para marcar presença mesmo antes de a permissão ser respondida.
    void sendHeartbeat(true);

    if ("geolocation" in navigator && navigator.geolocation) {
      const geoOptions: PositionOptions = {
        enableHighAccuracy: false,
        maximumAge: 60_000,
        timeout: 12_000,
      };
      navigator.geolocation.getCurrentPosition(
        handlePosition,
        handleGeoError,
        geoOptions,
      );
      watchId = navigator.geolocation.watchPosition(
        handlePosition,
        handleGeoError,
        geoOptions,
      );
    } else {
      statusRef.current = "INDISPONIVEL";
    }

    const intervalId = window.setInterval(() => {
      void sendHeartbeat(false);
    }, HEARTBEAT_INTERVAL_MS);

    const onVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        void sendHeartbeat(true);
      }
    };

    const onPageHide = () => {
      const body = JSON.stringify({ tipo: "offline" });
      if (typeof navigator.sendBeacon === "function") {
        navigator.sendBeacon(
          "/api/presenca",
          new Blob([body], { type: "application/json" }),
        );
      } else {
        void enviarPresenca({ tipo: "offline" });
      }
    };

    document.addEventListener("visibilitychange", onVisibilityChange);
    window.addEventListener("pagehide", onPageHide);

    return () => {
      cancelled = true;
      window.clearInterval(intervalId);
      document.removeEventListener("visibilitychange", onVisibilityChange);
      window.removeEventListener("pagehide", onPageHide);
      if (
        watchId !== null &&
        "geolocation" in navigator &&
        navigator.geolocation
      ) {
        navigator.geolocation.clearWatch(watchId);
      }
    };
  }, [disabled, queryClient, retryToken]);

  return (
    <PresencaClientContext.Provider
      value={{
        localizacaoStatus,
        solicitarLocalizacaoNovamente: () => setRetryToken((count) => count + 1),
      }}
    >
      {children}
    </PresencaClientContext.Provider>
  );
}
