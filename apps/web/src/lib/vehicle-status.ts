// Regra dos 4 estados do veículo no painel.
// moving = em movimento · stopped = parado com turno ativo
// nosignal = turno ativo mas o celular parou de responder · offshift = fora de turno

export type VehicleStatusKey = "moving" | "stopped" | "nosignal" | "offshift";

// O app manda sinal a cada ~30s mesmo parado. Sem contato por 3 min = "sem sinal".
export const SIGNAL_TIMEOUT_MS = 3 * 60 * 1000;
// Turno "esquecido" ligado há mais de 12h sem contato vira "fora de turno".
export const STALE_SHIFT_MS = 12 * 60 * 60 * 1000;
export const MOVING_MS = 1; // m/s (~3,6 km/h)

export function statusOf(
  v: { shiftActive: boolean; lastSeenAt: string | null; last: { recordedAt: string; speed: number | null } | null },
  now: number,
): VehicleStatusKey {
  const seen = v.lastSeenAt ? now - new Date(v.lastSeenAt).getTime() : Infinity;
  if (!v.shiftActive || seen > STALE_SHIFT_MS) return "offshift";
  if (seen > SIGNAL_TIMEOUT_MS) return "nosignal";
  const posAge = v.last ? now - new Date(v.last.recordedAt).getTime() : Infinity;
  return posAge < 60_000 && (v.last?.speed ?? 0) > MOVING_MS ? "moving" : "stopped";
}
