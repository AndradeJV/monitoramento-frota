"use client";

import "leaflet/dist/leaflet.css";
import L from "leaflet";
import { useEffect, useMemo, useState } from "react";
import { CircleMarker, MapContainer, Marker, Polyline, Popup, TileLayer, Tooltip, useMap } from "react-leaflet";
import type { Stop } from "@/lib/trip";
import { VEHICLE_TYPE_INFO, type VehicleTypeKey } from "@/lib/vehicle-types";
import { markerHtml } from "@/components/VehicleIcon";
import type { TrackPoint } from "./TripView";

const fmt = (t: number) =>
  new Date(t).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit", second: "2-digit", timeZone: "America/Sao_Paulo" });

const SPEEDS = [1, 10, 60, 300]; // multiplicadores do replay (300x = 1h em 12s)

function FitTrack({ track }: { track: TrackPoint[] }) {
  const map = useMap();
  useEffect(() => {
    if (track.length > 1) map.fitBounds(L.latLngBounds(track.map((p) => [p.lat, p.lng])), { padding: [40, 40] });
    else if (track.length === 1) map.setView([track[0].lat, track[0].lng], 16);
  }, [track, map]);
  return null;
}

function bearing(a: TrackPoint, b: TrackPoint) {
  const toRad = (d: number) => (d * Math.PI) / 180;
  const y = Math.sin(toRad(b.lng - a.lng)) * Math.cos(toRad(b.lat));
  const x =
    Math.cos(toRad(a.lat)) * Math.sin(toRad(b.lat)) -
    Math.sin(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.cos(toRad(b.lng - a.lng));
  return ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;
}

export default function TripMap({
  track,
  stops,
  vehicleType,
  center,
  zoom,
}: {
  track: TrackPoint[];
  stops: Stop[];
  vehicleType: VehicleTypeKey;
  center: [number, number];
  zoom: number;
}) {
  const t0 = track[0]?.t ?? 0;
  const t1 = track[track.length - 1]?.t ?? 0;
  const [time, setTime] = useState(t1); // começa mostrando o fim do dia
  const [playing, setPlaying] = useState(false);
  const [speedIdx, setSpeedIdx] = useState(2);

  // Replay: avança o relógio do trajeto.
  useEffect(() => {
    if (!playing) return;
    let last = performance.now();
    let raf = 0;
    const step = (now: number) => {
      const dt = now - last;
      last = now;
      setTime((t) => {
        const next = t + dt * SPEEDS[speedIdx];
        if (next >= t1) {
          setPlaying(false);
          return t1;
        }
        return next;
      });
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [playing, speedIdx, t1]);

  // Índice do último ponto até o tempo atual (busca binária).
  const idx = useMemo(() => {
    let lo = 0;
    let hi = track.length - 1;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (track[mid].t <= time) lo = mid;
      else hi = mid - 1;
    }
    return lo;
  }, [track, time]);

  const done = useMemo(() => track.slice(0, idx + 1).map((p) => [p.lat, p.lng] as [number, number]), [track, idx]);
  const all = useMemo(() => track.map((p) => [p.lat, p.lng] as [number, number]), [track]);

  const current = track[idx];
  const heading = idx > 0 ? bearing(track[idx - 1], track[idx]) : null;
  const color = VEHICLE_TYPE_INFO[vehicleType]?.color ?? "#2563eb";

  const vehicleIcon = useMemo(
    () =>
      L.divIcon({
        className: "",
        iconSize: [34, 34],
        iconAnchor: [17, 17],
        html: markerHtml({
          type: vehicleType,
          online: true,
          moving: (current?.speed ?? 0) > 1,
          heading,
          selected: false,
          label: current ? fmt(current.t) : null,
          large: false,
        }),
      }),
    [vehicleType, current, heading],
  );

  return (
    <div className="relative h-full w-full">
      <MapContainer center={center} zoom={zoom} className="h-full w-full">
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        <FitTrack track={track} />
        {all.length > 1 && <Polyline positions={all} pathOptions={{ color: "#94a3b8", weight: 4, opacity: 0.6 }} />}
        {done.length > 1 && <Polyline positions={done} pathOptions={{ color, weight: 5, opacity: 0.9 }} />}

        {track.length > 0 && (
          <CircleMarker center={[track[0].lat, track[0].lng]} radius={7} pathOptions={{ color: "#fff", fillColor: "#16a34a", fillOpacity: 1, weight: 3 }}>
            <Tooltip>Início · {fmt(t0)}</Tooltip>
          </CircleMarker>
        )}
        {track.length > 1 && (
          <CircleMarker
            center={[track[track.length - 1].lat, track[track.length - 1].lng]}
            radius={7}
            pathOptions={{ color: "#fff", fillColor: "#111827", fillOpacity: 1, weight: 3 }}
          >
            <Tooltip>Fim · {fmt(t1)}</Tooltip>
          </CircleMarker>
        )}

        {stops.map((s, i) => (
          <CircleMarker
            key={i}
            center={[s.lat, s.lng]}
            radius={10}
            pathOptions={{ color: "#fff", fillColor: "#d97706", fillOpacity: 0.95, weight: 2 }}
            eventHandlers={{ click: () => setTime(s.start) }}
          >
            <Tooltip direction="top" permanent className="!bg-amber-600 !text-white !border-0 !shadow">
              P{i + 1}
            </Tooltip>
            <Popup>
              <strong>Parada {i + 1}</strong>
              <br />
              {fmt(s.start)} – {fmt(s.end)}
              <br />
              {s.durationMin} min parado
            </Popup>
          </CircleMarker>
        ))}

        {current && <Marker position={[current.lat, current.lng]} icon={vehicleIcon} zIndexOffset={1000} />}
      </MapContainer>

      {track.length > 1 && (
        <div className="absolute bottom-4 left-4 right-4 z-[1000] mx-auto max-w-3xl rounded-xl bg-white/95 p-3 shadow-lg">
          <div className="flex items-center gap-3">
            <button
              onClick={() => {
                if (time >= t1) setTime(t0);
                setPlaying((p) => !p);
              }}
              className="w-24 shrink-0 rounded-lg bg-blue-700 px-3 py-2 text-sm font-medium text-white hover:bg-blue-800"
            >
              {playing ? "⏸ Pausar" : "▶ Replay"}
            </button>
            <input
              type="range"
              min={t0}
              max={t1}
              step={1000}
              value={time}
              onChange={(e) => {
                setPlaying(false);
                setTime(Number(e.target.value));
              }}
              className="flex-1 accent-blue-700"
              aria-label="Horário do trajeto"
            />
            <span className="w-20 shrink-0 text-right font-mono text-sm tabular-nums text-gray-800">{fmt(time)}</span>
            <button
              onClick={() => setSpeedIdx((i) => (i + 1) % SPEEDS.length)}
              className="w-16 shrink-0 rounded-lg border border-gray-300 px-2 py-2 text-sm text-gray-700 hover:bg-gray-50"
              title="Velocidade do replay"
            >
              {SPEEDS[speedIdx]}x
            </button>
          </div>
          <p className="mt-1 text-xs text-gray-500">
            Velocidade neste momento: {current?.speed != null ? `${Math.round(current.speed * 3.6)} km/h` : "—"} · clique numa
            parada (P) para ir até ela
          </p>
        </div>
      )}
    </div>
  );
}
