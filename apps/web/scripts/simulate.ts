// Simula motoristas enviando GPS para a API, para testar o painel sem celular.
// Uso: npm run simulate   (com o servidor rodando em http://localhost:3000)
import { PrismaClient } from "@prisma/client";

const API = process.env.API_URL ?? "http://localhost:3000";
const [cLat, cLng] = (process.env.MAP_CENTER ?? "-23.5505,-46.6333").split(",").map(Number);
const CENTER = { lat: cLat, lng: cLng };

const prisma = new PrismaClient();

async function main() {
  // --exceto ABC1D23,EFG4H56 → não simula esses veículos (ex.: o que está com um celular de verdade)
  const i = process.argv.indexOf("--exceto");
  const except = i >= 0 ? (process.argv[i + 1] ?? "").toUpperCase().split(",").filter(Boolean) : [];
  const vehicles = await prisma.vehicle.findMany({
    where: { active: true, deviceToken: { not: null }, plate: { notIn: except } },
  });
  await prisma.$disconnect();
  if (!vehicles.length) throw new Error("Nenhum veículo ativo com celular pareado.");

  const state = vehicles.map((v) => ({
    token: v.deviceToken!,
    name: v.name,
    lat: CENTER.lat + (Math.random() - 0.5) * 0.04,
    lng: CENTER.lng + (Math.random() - 0.5) * 0.04,
    heading: Math.random() * 360,
  }));

  console.log(`Simulando ${state.length} veículos → ${API} (Ctrl+C para parar)`);

  setInterval(async () => {
    for (const s of state) {
      s.heading = (s.heading + (Math.random() - 0.5) * 40 + 360) % 360;
      // Não deixa o veículo sair da cidade: se afastou demais, vira para o centro.
      if (Math.hypot(s.lat - CENTER.lat, s.lng - CENTER.lng) > 0.03) {
        s.heading = ((Math.atan2(CENTER.lng - s.lng, CENTER.lat - s.lat) * 180) / Math.PI + 360) % 360;
      }
      const speed = 8 + Math.random() * 8; // m/s
      const dist = speed * 3; // metros em 3s
      const rad = (s.heading * Math.PI) / 180;
      s.lat += (dist * Math.cos(rad)) / 111_320;
      s.lng += (dist * Math.sin(rad)) / (111_320 * Math.cos((s.lat * Math.PI) / 180));

      const res = await fetch(`${API}/api/positions`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${s.token}` },
        body: JSON.stringify({
          positions: [{ lat: s.lat, lng: s.lng, speed, heading: s.heading, accuracy: 5, timestamp: Date.now() }],
        }),
      }).catch((e) => ({ ok: false, status: String(e) }) as const);
      if (!res.ok) console.error(`${s.name}: falhou (${res.status})`);
    }
  }, 3000);
}

main();
