// Cálculos do trajeto de um veículo a partir dos pontos de GPS.
// Funções puras (sem banco), para serem testadas isoladamente.

export type TripPoint = { lat: number; lng: number; t: number; speed: number | null; accuracy?: number | null };

export type Stop = { lat: number; lng: number; start: number; end: number; durationMin: number };

export type TripStats = {
  distanceKm: number;
  maxSpeedKmh: number;
  movingMin: number;
  stoppedMin: number;
  firstAt: number | null;
  lastAt: number | null;
  stops: Stop[];
  points: number;
};

const R = 6371000; // raio da Terra (m)
const rad = (d: number) => (d * Math.PI) / 180;

export function haversineM(a: { lat: number; lng: number }, b: { lat: number; lng: number }) {
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

// Parâmetros de limpeza do GPS
const MAX_ACCURACY_M = 100; // pontos mais imprecisos que isso são descartados
const MAX_PLAUSIBLE_MS = 55; // ~200 km/h: saltos maiores são erro de GPS
const STOP_SPEED_MS = 1; // abaixo disso = parado
const STOP_RADIUS_M = 60; // parado = continua dentro deste raio
const MIN_STOP_MIN = 3; // paradas menores que isso não contam (semáforo, trânsito)
const GAP_MS = 10 * 60 * 1000; // sem pontos por mais que isso = celular desligado/sem sinal (não conta como movimento)

export function cleanPoints(points: TripPoint[]): TripPoint[] {
  const sorted = points
    .filter((p) => p.accuracy == null || p.accuracy <= MAX_ACCURACY_M)
    .sort((a, b) => a.t - b.t);
  const out: TripPoint[] = [];
  for (const p of sorted) {
    const prev = out[out.length - 1];
    if (prev) {
      const dt = (p.t - prev.t) / 1000;
      if (dt <= 0) continue;
      if (haversineM(prev, p) / dt > MAX_PLAUSIBLE_MS) continue; // salto impossível
    }
    out.push(p);
  }
  return out;
}

export function computeTrip(raw: TripPoint[]): TripStats {
  const pts = cleanPoints(raw);
  const empty: TripStats = {
    distanceKm: 0,
    maxSpeedKmh: 0,
    movingMin: 0,
    stoppedMin: 0,
    firstAt: null,
    lastAt: null,
    stops: [],
    points: 0,
  };
  if (!pts.length) return empty;

  let dist = 0;
  let movingMs = 0;
  let maxSpeed = 0;

  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1];
    const b = pts[i];
    const dt = b.t - a.t;
    if (dt > GAP_MS) continue; // buraco nos dados
    const d = haversineM(a, b);
    const segSpeed = d / (dt / 1000);
    const speed = b.speed ?? segSpeed;
    if (speed > STOP_SPEED_MS) {
      dist += d;
      movingMs += dt;
    }
    maxSpeed = Math.max(maxSpeed, Math.min(speed, MAX_PLAUSIBLE_MS));
  }

  // Paradas: sequência de pontos que fica dentro de um raio pequeno por tempo suficiente.
  const stops: Stop[] = [];
  let i = 0;
  while (i < pts.length) {
    const anchor = pts[i];
    let j = i + 1;
    while (j < pts.length && haversineM(anchor, pts[j]) <= STOP_RADIUS_M && pts[j].t - pts[j - 1].t <= GAP_MS) j++;
    const end = pts[j - 1];
    const durMin = (end.t - anchor.t) / 60000;
    if (durMin >= MIN_STOP_MIN) {
      const group = pts.slice(i, j);
      stops.push({
        lat: group.reduce((s, p) => s + p.lat, 0) / group.length,
        lng: group.reduce((s, p) => s + p.lng, 0) / group.length,
        start: anchor.t,
        end: end.t,
        durationMin: Math.round(durMin),
      });
      i = j;
    } else {
      i++;
    }
  }

  return {
    distanceKm: Math.round(dist / 100) / 10,
    maxSpeedKmh: Math.round(maxSpeed * 3.6),
    movingMin: Math.round(movingMs / 60000),
    stoppedMin: stops.reduce((s, st) => s + st.durationMin, 0),
    firstAt: pts[0].t,
    lastAt: pts[pts.length - 1].t,
    stops,
    points: pts.length,
  };
}

// Reduz a quantidade de pontos para desenhar no mapa (mantém primeiro e último).
export function downsample<T>(arr: T[], max: number): T[] {
  if (arr.length <= max) return arr;
  const step = arr.length / max;
  const out: T[] = [];
  for (let k = 0; k < max - 1; k++) out.push(arr[Math.floor(k * step)]);
  out.push(arr[arr.length - 1]);
  return out;
}

// Brasil não tem horário de verão desde 2019: o fuso de Brasília (e de SP) é UTC-3 fixo.
export const TZ_OFFSET = "-03:00";

export function dayRange(date: string): { start: Date; end: Date } | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return null;
  const start = new Date(`${date}T00:00:00${TZ_OFFSET}`);
  if (Number.isNaN(start.getTime())) return null;
  return { start, end: new Date(start.getTime() + 24 * 60 * 60 * 1000) };
}

export function todayLocal(now = new Date()): string {
  // Data de hoje no fuso local (UTC-3), formato AAAA-MM-DD
  const local = new Date(now.getTime() - 3 * 60 * 60 * 1000);
  return local.toISOString().slice(0, 10);
}
