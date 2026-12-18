"use client";

import dynamic from "next/dynamic";
import type { Stop } from "@/lib/trip";
import type { VehicleTypeKey } from "@/lib/vehicle-types";

export type TrackPoint = { lat: number; lng: number; t: number; speed: number | null };

// Leaflet só roda no navegador.
const TripMap = dynamic(() => import("./TripMap"), {
  ssr: false,
  loading: () => <div className="flex h-full items-center justify-center text-sm text-gray-500">Carregando mapa…</div>,
});

export default function TripView(props: {
  track: TrackPoint[];
  stops: Stop[];
  vehicleType: VehicleTypeKey;
  center: [number, number];
  zoom: number;
}) {
  return <TripMap {...props} />;
}
