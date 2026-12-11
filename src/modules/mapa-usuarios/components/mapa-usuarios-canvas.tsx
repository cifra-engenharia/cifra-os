"use client";

import "leaflet/dist/leaflet.css";
import "./mapa-usuarios.css";

import { useEffect, useRef } from "react";
import L from "leaflet";

import { formatarTelefoneFuncional } from "../mapa-usuarios.schemas";
import type { UsuarioMapaItem } from "../mapa-usuarios.service";

const BRAZIL_CENTER: [number, number] = [-14.235, -51.9253];
const BRAZIL_ZOOM = 4;
const FOCUS_ZOOM = 16;

const OSM_TILE_URL = "https://tile.openstreetmap.org/{z}/{x}/{y}.png";

const TILE_ATTRIBUTION =
  '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>';

function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function buildInfoCardHtml(user: UsuarioMapaItem): string {
  const nome = escapeHtml(user.nome);
  const telefone = escapeHtml(
    formatarTelefoneFuncional(user.telefoneFuncional) ?? "Não informado",
  );
  const statusText = user.online ? "Online" : "Offline";
  const statusClass = user.online
    ? "cifra-map-card-status-online"
    : "cifra-map-card-status-offline";

  return `
    <div class="cifra-map-card">
      <div class="cifra-map-card-name">${nome}</div>
      <div class="cifra-map-card-meta">Telefone funcional: ${telefone}</div>
      <div class="cifra-map-card-status ${statusClass}">
        <span class="cifra-map-card-status-dot" aria-hidden="true"></span>
        <span>${statusText}</span>
      </div>
    </div>
  `;
}

function createMarkerIcon(online: boolean, selected: boolean): L.DivIcon {
  const stateClass = online ? "cifra-map-dot-online" : "cifra-map-dot-offline";
  const selectedClass = selected ? "cifra-map-dot-selected" : "";
  const pulse = online ? '<span class="cifra-map-dot-pulse"></span>' : "";

  return L.divIcon({
    className: "cifra-map-marker-icon",
    iconSize: [24, 24],
    iconAnchor: [12, 12],
    popupAnchor: [0, -12],
    tooltipAnchor: [0, -14],
    html: `<div class="cifra-map-dot-wrapper ${selectedClass}">${pulse}<span class="cifra-map-dot ${stateClass}"></span></div>`,
  });
}

function spreadOverlappingCoords(
  users: Array<UsuarioMapaItem & { latitude: number; longitude: number }>,
): Map<string, [number, number]> {
  const groups = new Map<
    string,
    Array<UsuarioMapaItem & { latitude: number; longitude: number }>
  >();

  for (const user of users) {
    const key = `${user.latitude.toFixed(5)}:${user.longitude.toFixed(5)}`;
    const list = groups.get(key) ?? [];
    list.push(user);
    groups.set(key, list);
  }

  const coords = new Map<string, [number, number]>();
  for (const group of groups.values()) {
    if (group.length === 1) {
      const only = group[0];
      coords.set(only.id, [only.latitude, only.longitude]);
      continue;
    }
    const radius = 0.00014;
    group.forEach((user, index) => {
      const angle = (2 * Math.PI * index) / group.length;
      coords.set(user.id, [
        user.latitude + Math.sin(angle) * radius,
        user.longitude + Math.cos(angle) * radius,
      ]);
    });
  }
  return coords;
}

export type MapaUsuariosCanvasProps = {
  usuarios: UsuarioMapaItem[];
  selectedUserId: string | null;
  focusRequestId: number;
  onSelectUser?: (id: string) => void;
};

export function MapaUsuariosCanvas({
  usuarios,
  selectedUserId,
  focusRequestId,
  onSelectUser,
}: MapaUsuariosCanvasProps) {
  const wrapperRef = useRef<HTMLDivElement>(null);
  const mapHostRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const markersRef = useRef<Map<string, L.Marker>>(new Map());
  const hasFittedInitialBoundsRef = useRef(false);
  const onSelectRef = useRef(onSelectUser);

  useEffect(() => {
    onSelectRef.current = onSelectUser;
  }, [onSelectUser]);

  // Inicializa o mapa Leaflet uma única vez no cliente.
  useEffect(() => {
    const container = mapHostRef.current;
    if (!container || mapRef.current) return;
    const markers = markersRef.current;

    const map = L.map(container, {
      center: BRAZIL_CENTER,
      zoom: BRAZIL_ZOOM,
      zoomControl: true,
      scrollWheelZoom: true,
    });

    L.tileLayer(OSM_TILE_URL, {
      attribution: TILE_ATTRIBUTION,
      maxZoom: 19,
    }).addTo(map);

    mapRef.current = map;

    const resizeObserver =
      typeof ResizeObserver !== "undefined"
        ? new ResizeObserver(() => {
            map.invalidateSize({ animate: false });
          })
        : null;
    resizeObserver?.observe(container);

    return () => {
      resizeObserver?.disconnect();
      markers.clear();
      map.remove();
      mapRef.current = null;
      hasFittedInitialBoundsRef.current = false;
    };
  }, []);

  // Sincroniza marcadores com a lista atual de usuários com coordenadas.
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    const locatedUsers = usuarios.filter(
      (u): u is UsuarioMapaItem & { latitude: number; longitude: number } =>
        u.latitude !== null && u.longitude !== null,
    );
    const activeIds = new Set(locatedUsers.map((u) => u.id));
    const displayCoords = spreadOverlappingCoords(locatedUsers);

    // Remove marcadores que saíram da lista.
    for (const [id, marker] of markersRef.current.entries()) {
      if (!activeIds.has(id)) {
        marker.remove();
        markersRef.current.delete(id);
      }
    }

    // Cria ou atualiza marcadores existentes.
    for (const user of locatedUsers) {
      const latLng = displayCoords.get(user.id) ?? [
        user.latitude,
        user.longitude,
      ];
      const html = buildInfoCardHtml(user);
      const icon = createMarkerIcon(user.online, user.id === selectedUserId);
      const existing = markersRef.current.get(user.id);

      if (existing) {
        existing.setLatLng(latLng);
        existing.setIcon(icon);
        existing.setTooltipContent(html);
        existing.setPopupContent(html);
        existing.setZIndexOffset(
          user.id === selectedUserId ? 1000 : user.online ? 500 : 100,
        );
      } else {
        const marker = L.marker(latLng, {
          icon,
          title: user.nome,
          alt: `${user.nome} (${user.online ? "Online" : "Offline"})`,
          zIndexOffset:
            user.id === selectedUserId ? 1000 : user.online ? 500 : 100,
        });
        marker.bindTooltip(html, {
          direction: "top",
          opacity: 1,
          sticky: false,
        });
        marker.bindPopup(html, {
          closeButton: true,
          autoPan: true,
        });
        marker.on("click", () => {
          onSelectRef.current?.(user.id);
        });
        marker.addTo(map);
        markersRef.current.set(user.id, marker);
      }
    }

    // Enquadramento inicial quando chegam os primeiros usuários com localização.
    if (!hasFittedInitialBoundsRef.current && locatedUsers.length > 0) {
      hasFittedInitialBoundsRef.current = true;
      if (locatedUsers.length === 1) {
        const only = locatedUsers[0];
        map.setView([only.latitude, only.longitude], 13, { animate: false });
      } else {
        const bounds = L.latLngBounds(
          locatedUsers.map((u) => [u.latitude, u.longitude] as [number, number]),
        );
        map.fitBounds(bounds, { padding: [48, 48], maxZoom: 13 });
      }
    }
  }, [usuarios, selectedUserId]);

  // Dá foco e zoom suave no usuário escolhido na listagem abaixo.
  useEffect(() => {
    if (!selectedUserId || focusRequestId === 0) return;
    const map = mapRef.current;
    const marker = markersRef.current.get(selectedUserId);
    if (!map || !marker) return;

    const targetLatLng = marker.getLatLng();
    wrapperRef.current?.focus({ preventScroll: true });
    map.flyTo(targetLatLng, FOCUS_ZOOM, { duration: 0.85 });
    marker.openPopup();
  }, [selectedUserId, focusRequestId]);

  return (
    <div
      ref={wrapperRef}
      tabIndex={-1}
      role="region"
      aria-label="Mapa de localização dos usuários"
      data-testid="mapa-usuarios-canvas"
      className="cifra-map-container relative z-0 isolate h-[52vh] min-h-[360px] max-h-[580px] w-full border-b border-border bg-surface-muted outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-focus"
    >
      <div ref={mapHostRef} className="h-full w-full" />
    </div>
  );
}
