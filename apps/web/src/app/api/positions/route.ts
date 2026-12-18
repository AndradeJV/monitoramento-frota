import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { bus, type LivePosition, type VehicleStatus } from "@/lib/bus";
import { authenticateDevice } from "@/lib/device-auth";

// Recebe posições do app do motorista, em lote (o app acumula quando fica sem sinal).
// Auth: header "Authorization: Bearer <deviceToken>".

const Body = z.object({
  positions: z
    .array(
      z.object({
        lat: z.number().min(-90).max(90),
        lng: z.number().min(-180).max(180),
        speed: z.number().nullable().optional(),
        heading: z.number().nullable().optional(),
        accuracy: z.number().nullable().optional(),
        timestamp: z.number(), // ms epoch
      }),
    )
    .min(1)
    .max(500),
});

export async function POST(req: NextRequest) {
  const vehicle = await authenticateDevice(req);
  if (!vehicle) return NextResponse.json({ error: "dispositivo não autorizado" }, { status: 401 });

  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "payload inválido", issues: parsed.error.issues }, { status: 400 });
  }

  const rows = parsed.data.positions
    .sort((a, b) => a.timestamp - b.timestamp)
    .map((p) => ({
      vehicleId: vehicle.id,
      lat: p.lat,
      lng: p.lng,
      speed: p.speed ?? null,
      heading: p.heading ?? null,
      accuracy: p.accuracy ?? null,
      recordedAt: new Date(p.timestamp),
    }));

  await prisma.position.createMany({ data: rows });

  // Qualquer envio conta como contato. Se chegou posição, o turno está ativo
  // (compatível com versões do app que não avisam o início do turno).
  const now = new Date();
  await prisma.vehicle.update({
    where: { id: vehicle.id },
    data: { lastSeenAt: now, ...(vehicle.shiftActive ? {} : { shiftActive: true, shiftStartedAt: now }) },
  });
  const status: VehicleStatus = { vehicleId: vehicle.id, shiftActive: true, lastSeenAt: now.toISOString() };
  bus.emit("status", status);

  const last = rows[rows.length - 1];
  const live: LivePosition = {
    vehicleId: vehicle.id,
    lat: last.lat,
    lng: last.lng,
    speed: last.speed,
    heading: last.heading,
    recordedAt: last.recordedAt.toISOString(),
  };
  bus.emit("position", live);

  return NextResponse.json({ ok: true, saved: rows.length });
}
