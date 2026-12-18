// Gera um dia de expediente fictício (07h–17h) para cada veículo ativo, com
// deslocamentos e paradas, para testar e demonstrar o Histórico de trajeto.
// Uso: npm run demo:history -- [AAAA-MM-DD]   (padrão: ontem)
// NUNCA rodar em produção: insere posições falsas.
import { PrismaClient } from "@prisma/client";

if (process.env.NODE_ENV === "production") {
  console.error("Bloqueado: este script gera dados fictícios e não roda em produção.");
  process.exit(1);
}

const prisma = new PrismaClient();
const [cLat, cLng] = (process.env.MAP_CENTER ?? "-23.5505,-46.6333").split(",").map(Number);

function yesterday() {
  const d = new Date(Date.now() - 3 * 3600_000 - 24 * 3600_000);
  return d.toISOString().slice(0, 10);
}

async function main() {
  const date = process.argv[2] ?? yesterday();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new Error("Data inválida. Use AAAA-MM-DD.");

  const start = new Date(`${date}T07:00:00-03:00`).getTime();
  const end = new Date(`${date}T17:00:00-03:00`).getTime();
  const vehicles = await prisma.vehicle.findMany({ where: { active: true } });

  for (const v of vehicles) {
    // Apaga demo anterior do mesmo dia para poder rodar de novo
    await prisma.position.deleteMany({
      where: { vehicleId: v.id, recordedAt: { gte: new Date(start - 3600_000), lte: new Date(end + 3600_000) } },
    });

    let lat = cLat + (Math.random() - 0.5) * 0.03;
    let lng = cLng + (Math.random() - 0.5) * 0.03;
    let heading = Math.random() * 360;
    let t = start;
    const rows: {
      vehicleId: string;
      lat: number;
      lng: number;
      speed: number;
      heading: number;
      accuracy: number;
      recordedAt: Date;
    }[] = [];

    while (t < end) {
      // Trecho em movimento: 10–40 min
      const driveUntil = Math.min(end, t + (10 + Math.random() * 30) * 60_000);
      while (t < driveUntil) {
        heading = (heading + (Math.random() - 0.5) * 30 + 360) % 360;
        // puxa de volta para o centro se afastar demais
        if (Math.hypot(lat - cLat, lng - cLng) > 0.035) {
          heading = ((Math.atan2(cLng - lng, cLat - lat) * 180) / Math.PI + 360) % 360;
        }
        const speed = 6 + Math.random() * 10; // 22–58 km/h
        const dist = speed * 5;
        const r = (heading * Math.PI) / 180;
        lat += (dist * Math.cos(r)) / 111_320;
        lng += (dist * Math.sin(r)) / (111_320 * Math.cos((lat * Math.PI) / 180));
        rows.push({ vehicleId: v.id, lat, lng, speed, heading, accuracy: 5, recordedAt: new Date(t) });
        t += 5_000;
      }
      // Parada: 5–25 min (atendimento, coleta, embarque)
      const stopUntil = Math.min(end, t + (5 + Math.random() * 20) * 60_000);
      while (t < stopUntil) {
        rows.push({
          vehicleId: v.id,
          lat: lat + (Math.random() - 0.5) * 0.00008,
          lng: lng + (Math.random() - 0.5) * 0.00008,
          speed: 0,
          heading,
          accuracy: 8,
          recordedAt: new Date(t),
        });
        t += 30_000;
      }
    }

    for (let i = 0; i < rows.length; i += 2000) {
      await prisma.position.createMany({ data: rows.slice(i, i + 2000) });
    }
    console.log(`${v.name.padEnd(22)} ${rows.length} posições em ${date}`);
  }
}

main().finally(() => prisma.$disconnect());
