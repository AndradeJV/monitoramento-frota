import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";

export const dynamic = "force-dynamic";

// Lista veículos com a última posição conhecida (estado inicial do mapa).
export async function GET() {
  if (!(await getCurrentUser())) return NextResponse.json({ error: "não autenticado" }, { status: 401 });

  const vehicles = await prisma.vehicle.findMany({
    where: { active: true },
    orderBy: { name: "asc" },
    select: {
      id: true,
      name: true,
      plate: true,
      type: true,
      shiftActive: true,
      lastSeenAt: true,
      driver: { select: { name: true } },
      positions: { orderBy: { recordedAt: "desc" }, take: 1 },
    },
  });

  return NextResponse.json(
    vehicles.map(({ positions, driver, lastSeenAt, ...v }) => {
      const p = positions[0];
      return {
        ...v,
        driverName: driver?.name ?? null,
        lastSeenAt: lastSeenAt?.toISOString() ?? null,
        last: p
          ? {
              vehicleId: v.id,
              lat: p.lat,
              lng: p.lng,
              speed: p.speed,
              heading: p.heading,
              recordedAt: p.recordedAt.toISOString(),
            }
          : null,
      };
    }),
  );
}
