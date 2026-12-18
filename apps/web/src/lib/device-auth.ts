import "server-only";
import type { NextRequest } from "next/server";
import { prisma } from "./db";

// Autentica o app do motorista pelo token do veículo (header Authorization: Bearer ...).
export async function authenticateDevice(req: NextRequest) {
  const token = req.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
  if (!token) return null;
  const vehicle = await prisma.vehicle.findUnique({ where: { deviceToken: token } });
  return vehicle && vehicle.active ? vehicle : null;
}
