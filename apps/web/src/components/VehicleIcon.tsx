"use client";

import { Ambulance, Bike, Bus, Car, Shield, Tractor, Truck, Van, type LucideIcon } from "lucide-react";
import { renderToStaticMarkup } from "react-dom/server";
import { OFFLINE_COLOR, VEHICLE_TYPE_INFO, type VehicleTypeKey } from "@/lib/vehicle-types";

const ICONS: Record<VehicleTypeKey, LucideIcon> = {
  CARRO: Car,
  AMBULANCIA: Ambulance,
  VIATURA: Shield,
  CAMINHAO: Truck,
  ONIBUS: Bus,
  VAN: Van,
  MOTO: Bike,
  MAQUINA: Tractor,
};

export function VehicleGlyph({ type, size = 18, color = "currentColor" }: { type: VehicleTypeKey; size?: number; color?: string }) {
  const Icon = ICONS[type] ?? Car;
  return <Icon size={size} color={color} strokeWidth={2.2} />;
}

const svgCache = new Map<string, string>();
function glyphSvg(type: VehicleTypeKey, size: number) {
  const key = `${type}:${size}`;
  if (!svgCache.has(key)) svgCache.set(key, renderToStaticMarkup(<VehicleGlyph type={type} size={size} color="#fff" />));
  return svgCache.get(key)!;
}

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

// HTML do marcador: "crachá" redondo com o ícone do veículo, seta de direção
// (quando em movimento) e o nome embaixo. Usado como L.divIcon.
export function markerHtml(opts: {
  type: VehicleTypeKey;
  online: boolean;
  noSignal?: boolean;
  moving: boolean;
  heading: number | null;
  selected: boolean;
  label: string | null;
  large: boolean;
}) {
  const size = opts.large ? 44 : 34;
  const color = opts.online ? VEHICLE_TYPE_INFO[opts.type]?.color ?? "#2563eb" : OFFLINE_COLOR;
  const ring = opts.noSignal
    ? `0 0 0 4px rgba(220,38,38,.85),`
    : opts.selected
      ? `0 0 0 4px rgba(37,99,235,.45),`
      : "";
  const alert = opts.noSignal ? `<span class="vm-alert">!</span>` : "";
  const pulse = opts.online && opts.moving ? `<span class="vm-pulse" style="background:${color}"></span>` : "";
  const arrow =
    opts.online && opts.moving && opts.heading != null
      ? `<span class="vm-arrow" style="transform:rotate(${opts.heading}deg)"><span style="border-bottom-color:${color}"></span></span>`
      : "";
  const label = opts.label
    ? `<span class="vm-label${opts.large ? " vm-label-lg" : ""}">${esc(opts.label)}</span>`
    : "";

  return `
    <div class="vm" style="width:${size}px;height:${size}px">
      ${pulse}${arrow}${alert}
      <span class="vm-badge" style="background:${color};box-shadow:${ring}0 2px 6px rgba(0,0,0,.35);${opts.online ? "" : "opacity:.85"}">
        ${glyphSvg(opts.type, Math.round(size * 0.55))}
      </span>
      ${label}
    </div>`;
}
