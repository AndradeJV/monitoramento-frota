import "server-only";
import { createHash, randomBytes, randomInt } from "node:crypto";
import { prisma } from "./db";

// Pareamento do celular do motorista:
// 1. Admin gera um código temporário (QR) para um veículo.
// 2. App envia o código para POST /api/pair.
// 3. Servidor troca o código por um deviceToken novo — o celular anterior
//    daquele veículo deixa de funcionar na hora.

export const PAIRING_TTL_MS = 10 * 60 * 1000;
export const APP_SCHEME = "frotamotorista";

// Sem caracteres ambíguos (0/O, 1/I/L) — o motorista pode precisar digitar.
const ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";

export function normalizeCode(code: string) {
  return code.toUpperCase().replace(/[^A-Z0-9]/g, "");
}

const hashCode = (code: string) => createHash("sha256").update(normalizeCode(code)).digest("hex");

export async function createPairingCode(vehicleId: string, createdById: string) {
  const raw = Array.from({ length: 8 }, () => ALPHABET[randomInt(ALPHABET.length)]).join("");
  const code = `${raw.slice(0, 4)}-${raw.slice(4)}`;
  const expiresAt = new Date(Date.now() + PAIRING_TTL_MS);

  // Só um código válido por veículo: os anteriores são invalidados.
  await prisma.$transaction([
    prisma.pairingCode.updateMany({
      where: { vehicleId, usedAt: null, expiresAt: { gt: new Date() } },
      data: { expiresAt: new Date() },
    }),
    prisma.pairingCode.create({ data: { id: hashCode(code), vehicleId, expiresAt, createdById } }),
  ]);

  return { code, expiresAt };
}

export type RedeemResult =
  | { ok: true; token: string; vehicle: { name: string; plate: string } }
  | { ok: false; error: string };

export async function redeemPairingCode(code: string): Promise<RedeemResult> {
  const id = hashCode(code);
  const token = randomBytes(24).toString("hex");

  return prisma.$transaction(async (tx) => {
    // updateMany com condição = "marca como usado se ainda for válido", atômico.
    const claimed = await tx.pairingCode.updateMany({
      where: { id, usedAt: null, expiresAt: { gt: new Date() } },
      data: { usedAt: new Date() },
    });
    if (claimed.count === 0) return { ok: false, error: "Código inválido ou expirado. Peça um novo à central." };

    const pairing = await tx.pairingCode.findUniqueOrThrow({ where: { id } });
    const vehicle = await tx.vehicle.update({
      where: { id: pairing.vehicleId },
      data: { deviceToken: token, pairedAt: new Date() },
      select: { name: true, plate: true, active: true },
    });
    if (!vehicle.active) return { ok: false, error: "Veículo desativado." };

    return { ok: true, token, vehicle: { name: vehicle.name, plate: vehicle.plate } };
  });
}

// URL que vai dentro do QR. A câmera do iPhone/Android abre o app direto.
export function pairingUrl(serverUrl: string, code: string) {
  const q = new URLSearchParams({ server: serverUrl, code });
  return `${APP_SCHEME}://pair?${q}`;
}

// Endereço do servidor que o celular deve usar. Em dev, o painel pode estar
// aberto em localhost, que não funciona no celular — por isso PUBLIC_URL.
export function publicServerUrl(requestOrigin: string) {
  return (process.env.PUBLIC_URL || requestOrigin).replace(/\/+$/, "");
}
