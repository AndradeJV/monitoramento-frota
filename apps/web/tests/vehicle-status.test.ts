import { describe, expect, it } from "vitest";
import { statusOf } from "@/lib/vehicle-status";

const NOW = Date.UTC(2026, 11, 18, 15, 0, 0);
const ago = (ms: number) => new Date(NOW - ms).toISOString();
const base = { shiftActive: true, lastSeenAt: ago(10_000), last: { recordedAt: ago(10_000), speed: 12 } };

describe("status do veículo no painel", () => {
  it("turno ativo, posição recente e andando → em movimento", () => {
    expect(statusOf(base, NOW)).toBe("moving");
  });
  it("turno ativo e parado, mas o celular respondendo → parado (não offline!)", () => {
    expect(statusOf({ ...base, last: { recordedAt: ago(20 * 60_000), speed: 0 } }, NOW)).toBe("stopped");
  });
  it("turno ativo e sem contato há 4 min → sem sinal", () => {
    expect(statusOf({ ...base, lastSeenAt: ago(4 * 60_000) }, NOW)).toBe("nosignal");
  });
  it("turno encerrado → fora de turno, mesmo com posição recente", () => {
    expect(statusOf({ ...base, shiftActive: false }, NOW)).toBe("offshift");
  });
  it("turno esquecido ligado há mais de 12h sem contato → fora de turno", () => {
    expect(statusOf({ ...base, lastSeenAt: ago(13 * 3600_000) }, NOW)).toBe("offshift");
  });
  it("velocidade antiga não conta como movimento", () => {
    expect(statusOf({ ...base, last: { recordedAt: ago(5 * 60_000), speed: 15 } }, NOW)).toBe("stopped");
  });
  it("veículo nunca usado → fora de turno", () => {
    expect(statusOf({ shiftActive: false, lastSeenAt: null, last: null }, NOW)).toBe("offshift");
  });
});
