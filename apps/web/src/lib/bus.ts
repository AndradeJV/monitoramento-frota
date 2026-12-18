import { EventEmitter } from "node:events";

// Barramento em memória: a API de posições publica, o stream SSE repassa ao painel.
// Funciona com uma única instância do servidor. Para escalar horizontalmente,
// troque por Redis Pub/Sub ou Postgres LISTEN/NOTIFY.

export type LivePosition = {
  vehicleId: string;
  lat: number;
  lng: number;
  speed: number | null;
  heading: number | null;
  recordedAt: string;
};

// Mudança de status do turno/contato do celular.
export type VehicleStatus = {
  vehicleId: string;
  shiftActive: boolean;
  lastSeenAt: string | null;
};

const g = globalThis as unknown as { fleetBus?: EventEmitter };

export const bus = g.fleetBus ?? new EventEmitter();
bus.setMaxListeners(0);
g.fleetBus = bus;
