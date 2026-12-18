import { describe, expect, it } from "vitest";
import { cleanPoints, computeTrip, dayRange, downsample, haversineM, todayLocal, type TripPoint } from "@/lib/trip";

const T0 = Date.UTC(2026, 11, 17, 10, 0, 0);
// Anda para o norte a v m/s, um ponto a cada `every` segundos
function straight(n: number, v: number, every = 5, start = T0, lat0 = -23.55): TripPoint[] {
  return Array.from({ length: n }, (_, i) => ({
    lat: lat0 + (v * every * i) / 111_195,
    lng: -46.31,
    t: start + i * every * 1000,
    speed: v,
    accuracy: 5,
  }));
}
function parked(minutes: number, start: number, lat = -23.55, lng = -46.31): TripPoint[] {
  return Array.from({ length: minutes * 2 + 1 }, (_, i) => ({ lat, lng, t: start + i * 30_000, speed: 0, accuracy: 8 }));
}

describe("haversineM", () => {
  it("1 grau de latitude ≈ 111,2 km", () => {
    expect(haversineM({ lat: 0, lng: 0 }, { lat: 1, lng: 0 })).toBeCloseTo(111_195, -2);
  });
  it("mesmo ponto = 0", () => {
    expect(haversineM({ lat: -23.5, lng: -46.3 }, { lat: -23.5, lng: -46.3 })).toBe(0);
  });
});

describe("cleanPoints", () => {
  it("descarta salto impossível de GPS (teletransporte)", () => {
    const pts = straight(3, 10);
    pts.splice(2, 0, { lat: -22.9, lng: -43.2, t: pts[1].t + 2000, speed: 10 }); // "Rio de Janeiro" 2s depois
    expect(cleanPoints(pts)).toHaveLength(3);
  });
  it("descarta pontos muito imprecisos", () => {
    const pts = straight(3, 10);
    pts[1].accuracy = 500;
    expect(cleanPoints(pts)).toHaveLength(2);
  });
  it("ordena por horário (fila offline chega fora de ordem)", () => {
    const pts = straight(4, 10).reverse();
    const out = cleanPoints(pts);
    expect(out.map((p) => p.t)).toEqual([...out.map((p) => p.t)].sort((a, b) => a - b));
  });
});

describe("computeTrip", () => {
  it("dia vazio", () => {
    expect(computeTrip([])).toMatchObject({ distanceKm: 0, points: 0, stops: [] });
  });

  it("10 min a 10 m/s ≈ 6 km, vel. máx 36 km/h", () => {
    const s = computeTrip(straight(121, 10)); // 600 s
    expect(s.distanceKm).toBeCloseTo(6, 1);
    expect(s.maxSpeedKmh).toBe(36);
    expect(s.movingMin).toBe(10);
    expect(s.stops).toHaveLength(0);
  });

  it("detecta parada de 10 min e ignora parada curta (semáforo)", () => {
    const drive1 = straight(60, 10);
    const endOfDrive = drive1[drive1.length - 1];
    const stop = parked(10, endOfDrive.t + 5000, endOfDrive.lat);
    const drive2 = straight(60, 10, 5, stop[stop.length - 1].t + 5000, endOfDrive.lat);
    const light = parked(1, drive2[drive2.length - 1].t + 5000, drive2[drive2.length - 1].lat);
    const s = computeTrip([...drive1, ...stop, ...drive2, ...light]);
    expect(s.stops).toHaveLength(1);
    expect(s.stops[0].durationMin).toBe(10);
  });

  it("buraco nos dados (celular desligado) não vira km rodado", () => {
    const a = straight(10, 10);
    const b = straight(10, 10, 5, a[9].t + 60 * 60 * 1000, -23.40); // 1h depois, longe
    const s = computeTrip([...a, ...b]);
    expect(s.distanceKm).toBeLessThan(1);
  });
});

describe("datas (fuso de Brasília, UTC-3)", () => {
  it("dayRange cobre 00:00–24:00 locais", () => {
    const r = dayRange("2026-12-17")!;
    expect(r.start.toISOString()).toBe("2026-12-17T03:00:00.000Z");
    expect(r.end.toISOString()).toBe("2026-12-18T03:00:00.000Z");
  });
  it("dayRange rejeita formato inválido", () => {
    expect(dayRange("17/12/2026")).toBeNull();
    expect(dayRange("2026-13-45")).toBeNull();
  });
  it("todayLocal: 01:00 UTC ainda é 'ontem' no Brasil", () => {
    expect(todayLocal(new Date("2026-12-18T01:00:00Z"))).toBe("2026-12-17");
    expect(todayLocal(new Date("2026-12-18T04:00:00Z"))).toBe("2026-12-18");
  });
});

describe("downsample", () => {
  it("mantém primeiro e último e respeita o máximo", () => {
    const arr = Array.from({ length: 10_000 }, (_, i) => i);
    const out = downsample(arr, 100);
    expect(out).toHaveLength(100);
    expect(out[0]).toBe(0);
    expect(out[99]).toBe(9999);
  });
});
