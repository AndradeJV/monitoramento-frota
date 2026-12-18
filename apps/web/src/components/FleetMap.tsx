"use client";

import "leaflet/dist/leaflet.css";
import L from "leaflet";
import { useEffect, useMemo, useRef } from "react";
import { MapContainer, Marker, Popup, TileLayer, useMap } from "react-leaflet";
import type { VehicleView } from "./Dashboard";
import { markerHtml } from "./VehicleIcon";
import { VEHICLE_TYPE_INFO } from "@/lib/vehicle-types";

const ANIM_MS = 1500; // duração do deslize entre duas posições

function FlyTo({ target }: { target: [number, number] | null }) {
  const map = useMap();
  useEffect(() => {
    if (target) map.flyTo(target, Math.max(map.getZoom(), 15), { duration: 0.8 });
  }, [target, map]);
  return null;
}

// Enquadra todos os veículos com posição. `trigger` muda → reenquadra.
function FitAll({ points, trigger }: { points: [number, number][]; trigger: number }) {
  const map = useMap();
  const pointsRef = useRef(points);
  pointsRef.current = points;
  useEffect(() => {
    if (!trigger) return;
    const pts = pointsRef.current;
    if (pts.length === 1) map.flyTo(pts[0], 15, { duration: 0.8 });
    else if (pts.length > 1) map.flyToBounds(L.latLngBounds(pts), { padding: [60, 60], maxZoom: 16, duration: 0.8 });
  }, [trigger, map]);
  return null;
}

// Quando o container muda de tamanho (tela cheia, painel escondido), o Leaflet precisa recalcular.
function AutoResize() {
  const map = useMap();
  useEffect(() => {
    const ro = new ResizeObserver(() => map.invalidateSize());
    ro.observe(map.getContainer());
    return () => ro.disconnect();
  }, [map]);
  return null;
}

// Marcador que desliza suavemente da posição anterior até a nova.
function AnimatedVehicleMarker({
  vehicle,
  selected,
  showLabel,
  large,
  onSelect,
}: {
  vehicle: VehicleView;
  selected: boolean;
  showLabel: boolean;
  large: boolean;
  onSelect: (id: string) => void;
}) {
  const last = vehicle.last!;
  const markerRef = useRef<L.Marker | null>(null);
  const shown = useRef<[number, number]>([last.lat, last.lng]);
  const frame = useRef<number | null>(null);

  useEffect(() => {
    const marker = markerRef.current;
    if (!marker) return;
    const from = shown.current;
    const to: [number, number] = [last.lat, last.lng];
    if (from[0] === to[0] && from[1] === to[1]) return;

    const start = performance.now();
    const step = (now: number) => {
      const t = Math.min(1, (now - start) / ANIM_MS);
      const e = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2; // ease-in-out
      const pos: [number, number] = [from[0] + (to[0] - from[0]) * e, from[1] + (to[1] - from[1]) * e];
      marker.setLatLng(pos);
      shown.current = pos;
      if (t < 1) frame.current = requestAnimationFrame(step);
    };
    if (frame.current) cancelAnimationFrame(frame.current);
    frame.current = requestAnimationFrame(step);
    return () => {
      if (frame.current) cancelAnimationFrame(frame.current);
    };
  }, [last.lat, last.lng]);

  const size = large ? 44 : 34;
  const icon = useMemo(
    () =>
      L.divIcon({
        className: "",
        iconSize: [size, size],
        iconAnchor: [size / 2, size / 2],
        popupAnchor: [0, -size / 2],
        html: markerHtml({
          type: vehicle.type,
          online: vehicle.online,
          noSignal: vehicle.status === "nosignal",
          moving: vehicle.moving,
          heading: last.heading,
          selected,
          label: showLabel ? vehicle.name : null,
          large,
        }),
      }),
    [vehicle.type, vehicle.online, vehicle.status, vehicle.name, vehicle.moving, last.heading, selected, showLabel, large, size],
  );

  return (
    <Marker
      ref={markerRef}
      position={shown.current}
      icon={icon}
      zIndexOffset={selected ? 1000 : vehicle.online ? 500 : 0}
      eventHandlers={{ click: () => onSelect(vehicle.id) }}
    >
      <Popup>
        <strong>{vehicle.name}</strong>
        <br />
        {VEHICLE_TYPE_INFO[vehicle.type]?.label} · Placa {vehicle.plate}
        {vehicle.driverName && (
          <>
            <br />
            Motorista: {vehicle.driverName}
          </>
        )}
        <br />
        Velocidade: {last.speed != null ? `${Math.round(last.speed * 3.6)} km/h` : "—"}
        <br />
        Atualizado: {new Date(last.recordedAt).toLocaleTimeString("pt-BR")}
        <br />
        <a href={`/historico?veiculo=${vehicle.id}`}>Ver trajeto de hoje →</a>
      </Popup>
    </Marker>
  );
}

export default function FleetMap({
  vehicles,
  selectedId,
  onSelect,
  center,
  zoom,
  showLabels,
  large,
  fitTrigger,
}: {
  vehicles: VehicleView[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  center: [number, number];
  zoom: number;
  showLabels: boolean;
  large: boolean;
  fitTrigger: number;
}) {
  const selected = vehicles.find((v) => v.id === selectedId)?.last;
  const withPos = vehicles.filter((v) => v.last);

  return (
    <MapContainer center={center} zoom={zoom} className="h-full w-full" zoomControl={!large}>
      <TileLayer
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
        url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
      />
      <AutoResize />
      <FlyTo target={selected ? [selected.lat, selected.lng] : null} />
      <FitAll points={withPos.map((v) => [v.last!.lat, v.last!.lng])} trigger={fitTrigger} />
      {withPos.map((v) => (
        <AnimatedVehicleMarker
          key={v.id}
          vehicle={v}
          selected={v.id === selectedId}
          showLabel={showLabels}
          large={large}
          onSelect={onSelect}
        />
      ))}
    </MapContainer>
  );
}
