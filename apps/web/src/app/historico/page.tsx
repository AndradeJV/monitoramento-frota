import Link from "next/link";
import { prisma } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { audit } from "@/lib/audit";
import { getOrg } from "@/lib/org";
import { computeTrip, dayRange, downsample, todayLocal } from "@/lib/trip";
import TripView from "./TripView";

export const metadata = { title: "Histórico de trajeto · Monitoramento da Frota" };

const MAX_POINTS_DB = 50_000; // ~2 dias de pontos a cada 3s; protege o servidor
const MAX_POINTS_MAP = 4_000; // o navegador desenha bem até isso

const fmtTime = (t: number | null) =>
  t ? new Date(t).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit", timeZone: "America/Sao_Paulo" }) : "—";

const fmtDuration = (min: number) => (min >= 60 ? `${Math.floor(min / 60)}h ${String(min % 60).padStart(2, "0")}min` : `${min} min`);

export default async function HistoryPage({
  searchParams,
}: {
  searchParams: Promise<{ veiculo?: string; data?: string }>;
}) {
  const user = await requireUser();
  const org = getOrg();
  const { veiculo, data } = await searchParams;
  const date = data && dayRange(data) ? data : todayLocal();
  const range = dayRange(date)!;

  const vehicles = await prisma.vehicle.findMany({
    orderBy: [{ active: "desc" }, { name: "asc" }],
    select: { id: true, name: true, plate: true, type: true, driver: { select: { name: true } } },
  });
  const vehicle = vehicles.find((v) => v.id === veiculo) ?? null;

  const positions = vehicle
    ? await prisma.position.findMany({
        where: { vehicleId: vehicle.id, recordedAt: { gte: range.start, lt: range.end } },
        orderBy: { recordedAt: "asc" },
        take: MAX_POINTS_DB,
        select: { lat: true, lng: true, speed: true, accuracy: true, recordedAt: true },
      })
    : [];

  const points = positions.map((p) => ({
    lat: p.lat,
    lng: p.lng,
    speed: p.speed,
    accuracy: p.accuracy,
    t: p.recordedAt.getTime(),
  }));
  const stats = computeTrip(points);
  if (vehicle) {
    // LGPD: consulta de localização (dado pessoal do motorista) fica registrada.
    await audit("history.view", {
      user: { id: user.id, name: user.name },
      entity: "Vehicle",
      entityId: vehicle.id,
      details: { plate: vehicle.plate, date, driver: vehicle.driver?.name ?? null },
    });
  }
  const track = downsample(points, MAX_POINTS_MAP).map(({ lat, lng, t, speed }) => ({ lat, lng, t, speed }));

  return (
    <div className="flex h-screen flex-col md:flex-row">
      <aside className="w-full shrink-0 overflow-y-auto border-b border-gray-200 bg-white p-4 md:w-80 md:border-b-0 md:border-r">
        <Link href="/" className="text-sm text-blue-700 hover:underline">
          ← Mapa ao vivo
        </Link>
        <h1 className="mt-2 text-lg font-semibold text-gray-900">Histórico de trajeto</h1>
        <p className="text-xs text-gray-500">{org.name}</p>

        {/* GET form: a URL fica compartilhável (?veiculo=...&data=...) */}
        <form className="mt-4 grid gap-3" action="/historico">
          <label className="text-sm font-medium text-gray-700">
            Veículo
            <select
              name="veiculo"
              defaultValue={vehicle?.id ?? ""}
              className="mt-1 block w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-gray-900"
              required
            >
              <option value="" disabled>
                Escolha um veículo
              </option>
              {vehicles.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.name} · {v.plate}
                </option>
              ))}
            </select>
          </label>
          <label className="text-sm font-medium text-gray-700">
            Dia
            <input
              type="date"
              name="data"
              defaultValue={date}
              max={todayLocal()}
              className="mt-1 block w-full rounded-lg border border-gray-300 px-3 py-2 text-gray-900"
            />
          </label>
          <button className="rounded-lg bg-blue-700 px-4 py-2 text-sm font-medium text-white hover:bg-blue-800">
            Ver trajeto
          </button>
        </form>

        {vehicle && (
          <div className="mt-6">
            <p className="font-medium text-gray-900">{vehicle.name}</p>
            <p className="text-xs text-gray-500">
              {vehicle.plate}
              {vehicle.driver ? ` · ${vehicle.driver.name}` : ""}
            </p>

            {stats.points === 0 ? (
              <p className="mt-4 rounded-lg bg-gray-50 px-3 py-3 text-sm text-gray-600">
                Nenhuma posição registrada neste dia.
              </p>
            ) : (
              <>
                <dl className="mt-4 grid grid-cols-2 gap-2 text-center">
                  {[
                    { k: "Distância", v: `${stats.distanceKm.toLocaleString("pt-BR")} km` },
                    { k: "Vel. máxima", v: `${stats.maxSpeedKmh} km/h` },
                    { k: "Em movimento", v: fmtDuration(stats.movingMin) },
                    { k: "Parado", v: fmtDuration(stats.stoppedMin) },
                    { k: "Primeiro sinal", v: fmtTime(stats.firstAt) },
                    { k: "Último sinal", v: fmtTime(stats.lastAt) },
                  ].map((s) => (
                    <div key={s.k} className="rounded-lg bg-gray-50 px-2 py-2">
                      <dt className="text-[11px] uppercase tracking-wide text-gray-500">{s.k}</dt>
                      <dd className="text-base font-semibold text-gray-900">{s.v}</dd>
                    </div>
                  ))}
                </dl>

                <h2 className="mt-6 text-sm font-semibold text-gray-900">Paradas ({stats.stops.length})</h2>
                {stats.stops.length ? (
                  <ol className="mt-2 space-y-1 text-sm text-gray-700">
                    {stats.stops.map((s, i) => (
                      <li key={i} className="flex justify-between rounded-md px-2 py-1 odd:bg-gray-50">
                        <span>
                          {i + 1}. {fmtTime(s.start)}–{fmtTime(s.end)}
                        </span>
                        <span className="text-gray-500">{fmtDuration(s.durationMin)}</span>
                      </li>
                    ))}
                  </ol>
                ) : (
                  <p className="mt-2 text-sm text-gray-500">Nenhuma parada de 3 min ou mais.</p>
                )}
              </>
            )}
          </div>
        )}
      </aside>

      <main className="relative min-h-[50vh] flex-1">
        <TripView
          key={`${vehicle?.id}-${date}`}
          track={track}
          stops={stats.stops}
          vehicleType={vehicle?.type ?? "CARRO"}
          center={org.mapCenter}
          zoom={org.mapZoom}
        />
        {!vehicle && (
          <div className="pointer-events-none absolute inset-0 z-[1000] flex items-center justify-center">
            <p className="rounded-xl bg-white/95 px-5 py-3 text-gray-700 shadow">Escolha um veículo e um dia ao lado.</p>
          </div>
        )}
      </main>
    </div>
  );
}
