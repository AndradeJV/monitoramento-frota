import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { bus, type VehicleStatus } from "@/lib/bus";
import { authenticateDevice } from "@/lib/device-auth";

// O app avisa início/fim do turno. Assim o painel distingue "fora de turno"
// de "sem sinal" (turno ligado mas o celular parou de responder).
const Body = z.object({ action: z.enum(["start", "end"]) });

export async function POST(req: NextRequest) {
  const vehicle = await authenticateDevice(req);
  if (!vehicle) return NextResponse.json({ error: "dispositivo não autorizado" }, { status: 401 });

  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "payload inválido" }, { status: 400 });

  const now = new Date();
  const start = parsed.data.action === "start";
  const v = await prisma.vehicle.update({
    where: { id: vehicle.id },
    data: { shiftActive: start, lastSeenAt: now, ...(start ? { shiftStartedAt: now } : {}) },
  });

  const status: VehicleStatus = { vehicleId: v.id, shiftActive: v.shiftActive, lastSeenAt: now.toISOString() };
  bus.emit("status", status);
  return NextResponse.json({ ok: true, shiftActive: v.shiftActive });
}
