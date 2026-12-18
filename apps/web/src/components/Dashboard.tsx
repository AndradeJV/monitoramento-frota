"use client";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useMemo, useState } from "react";
import type { LivePosition, VehicleStatus } from "@/lib/bus";
import { logout } from "@/app/login/actions";
import { VEHICLE_TYPE_INFO, OFFLINE_COLOR, type VehicleTypeKey } from "@/lib/vehicle-types";
import { VehicleGlyph } from "./VehicleIcon";
import { statusOf, type VehicleStatusKey } from "@/lib/vehicle-status";

const FleetMap = dynamic(() => import("./FleetMap"), { ssr: false });

type Vehicle = {
  id: string;
  name: string;
  plate: string;
  type: VehicleTypeKey;
  driverName: string | null;
  shiftActive: boolean;
  lastSeenAt: string | null;
  last: LivePosition | null;
};

export type { VehicleStatusKey };
export type VehicleView = Vehicle & { status: VehicleStatusKey; online: boolean; moving: boolean };

// No modo monitor, reenquadra todos os veículos de tempos em tempos.
const MONITOR_REFIT_MS = 2 * 60 * 1000;

function timeAgo(iso: string, now: number) {
  const s = Math.max(0, Math.round((now - new Date(iso).getTime()) / 1000));
  if (s < 60) return `há ${s}s`;
  if (s < 3600) return `há ${Math.floor(s / 60)} min`;
  return `há ${Math.floor(s / 3600)} h`;
}

const kmh = (ms: number | null | undefined) => (ms != null ? `${Math.round(ms * 3.6)} km/h` : "—");

const ROLE_LABEL = { ADMIN: "Administrador", OPERATOR: "Operador" } as const;

type Org = { name: string; city: string; logoUrl: string | null; mapCenter: [number, number]; mapZoom: number };

// Mantém a tela acesa enquanto o modo monitor estiver ativo (quando o navegador suporta).
function useWakeLock(active: boolean) {
  useEffect(() => {
    if (!active || !("wakeLock" in navigator)) return;
    let lock: WakeLockSentinel | null = null;
    const request = () =>
      navigator.wakeLock
        .request("screen")
        .then((l) => (lock = l))
        .catch(() => {});
    request();
    const onVisible = () => document.visibilityState === "visible" && request();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      document.removeEventListener("visibilitychange", onVisible);
      lock?.release().catch(() => {});
    };
  }, [active]);
}

// Esconde o cursor depois de alguns segundos parado (para telão).
function useIdleCursor(active: boolean) {
  const [idle, setIdle] = useState(false);
  useEffect(() => {
    if (!active) return setIdle(false);
    let t = setTimeout(() => setIdle(true), 3000);
    const onMove = () => {
      setIdle(false);
      clearTimeout(t);
      t = setTimeout(() => setIdle(true), 3000);
    };
    window.addEventListener("mousemove", onMove);
    return () => {
      clearTimeout(t);
      window.removeEventListener("mousemove", onMove);
    };
  }, [active]);
  return idle;
}

function StatusDot({ v }: { v: VehicleView }) {
  if (v.status === "offshift") return <span className="text-xs font-medium text-gray-500">fora de turno</span>;
  if (v.status === "nosignal") return <span className="text-xs font-semibold text-red-700">● sem sinal</span>;
  return v.moving ? (
    <span className="text-xs font-medium text-green-700">● {kmh(v.last?.speed)}</span>
  ) : (
    <span className="text-xs font-medium text-amber-700">● parado</span>
  );
}

function VehicleAvatar({ v, size = 32 }: { v: VehicleView; size?: number }) {
  return (
    <span
      className={`flex shrink-0 items-center justify-center rounded-full ${v.status === "nosignal" ? "ring-[3px] ring-red-500" : ""}`}
      style={{ width: size, height: size, background: v.online ? VEHICLE_TYPE_INFO[v.type]?.color : OFFLINE_COLOR }}
    >
      <VehicleGlyph type={v.type} size={Math.round(size * 0.55)} color="#fff" />
    </span>
  );
}

export default function Dashboard({
  user,
  org,
}: {
  user: { name: string; role: keyof typeof ROLE_LABEL };
  org: Org;
}) {
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [connected, setConnected] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const [query, setQuery] = useState("");
  const [showLabels, setShowLabels] = useState(true);
  const [fitTrigger, setFitTrigger] = useState(0);
  const [monitor, setMonitor] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);
  const [fsSupported, setFsSupported] = useState(false);

  // ?monitor=1 abre direto no modo monitor (útil para um PC dedicado ao telão).
  useEffect(() => {
    if (new URLSearchParams(window.location.search).get("monitor") === "1") setMonitor(true);
    setFsSupported(!!document.fullscreenEnabled);
  }, []);

  useEffect(() => {
    // Sessão expirada (401) → volta para o login.
    const loadVehicles = () =>
      fetch("/api/vehicles").then((r) => {
        if (r.status === 401) {
          window.location.href = "/login";
          return;
        }
        return r.json().then((list: Vehicle[]) => {
          setVehicles(list);
          setFitTrigger((n) => (n === 0 ? 1 : n)); // enquadra na primeira carga
        });
      });
    loadVehicles();

    const es = new EventSource("/api/stream");
    es.onopen = () => {
      setConnected(true);
      loadVehicles(); // ressincroniza o que chegou enquanto estava desconectado
    };
    es.onerror = () => {
      setConnected(false);
      // Se o servidor recusou (ex.: 401), o EventSource desiste; confere a sessão.
      if (es.readyState === EventSource.CLOSED) loadVehicles();
    };
    es.addEventListener("position", (e) => {
      const p: LivePosition = JSON.parse((e as MessageEvent).data);
      setVehicles((list) => list.map((v) => (v.id === p.vehicleId ? { ...v, last: p } : v)));
    });
    es.addEventListener("status", (e) => {
      const st: VehicleStatus = JSON.parse((e as MessageEvent).data);
      setVehicles((list) =>
        list.map((v) => (v.id === st.vehicleId ? { ...v, shiftActive: st.shiftActive, lastSeenAt: st.lastSeenAt } : v)),
      );
    });

    const tick = setInterval(() => setNow(Date.now()), 1000);
    return () => {
      es.close();
      clearInterval(tick);
    };
  }, []);

  // ---------- modo monitor / tela cheia ----------
  useWakeLock(monitor);
  const cursorHidden = useIdleCursor(monitor);

  useEffect(() => {
    const onChange = () => {
      const fs = !!document.fullscreenElement;
      setFullscreen(fs);
      if (!fs) setMonitor((m) => (m && document.fullscreenEnabled ? false : m)); // Esc sai do modo monitor
    };
    document.addEventListener("fullscreenchange", onChange);
    return () => document.removeEventListener("fullscreenchange", onChange);
  }, []);

  const enterMonitor = useCallback(() => {
    setMonitor(true);
    setSelectedId(null);
    setFitTrigger((n) => n + 1);
    // Página inteira em tela cheia (o layout troca de componente ao entrar no modo monitor).
    document.documentElement.requestFullscreen?.().catch(() => {}); // iPhone não suporta
  }, []);

  const exitMonitor = useCallback(() => {
    setMonitor(false);
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
  }, []);

  useEffect(() => {
    if (!monitor) return;
    const t = setInterval(() => setFitTrigger((n) => n + 1), MONITOR_REFIT_MS);
    return () => clearInterval(t);
  }, [monitor]);

  // ---------- dados derivados ----------
  const view: VehicleView[] = useMemo(
    () =>
      vehicles.map((v) => {
        const status = statusOf(v, now);
        return { ...v, status, online: status === "moving" || status === "stopped", moving: status === "moving" };
      }),
    [vehicles, now],
  );

  const counts = {
    moving: view.filter((v) => v.status === "moving").length,
    stopped: view.filter((v) => v.status === "stopped").length,
    nosignal: view.filter((v) => v.status === "nosignal").length,
    offshift: view.filter((v) => v.status === "offshift").length,
  };

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = q
      ? view.filter((v) => [v.name, v.plate, v.driverName ?? ""].some((s) => s.toLowerCase().includes(q)))
      : view;
    // Em operação primeiro, depois por nome
    const rank: Record<VehicleStatusKey, number> = { nosignal: 0, moving: 1, stopped: 2, offshift: 3 };
    return [...list].sort((a, b) => rank[a.status] - rank[b.status] || a.name.localeCompare(b.name, "pt-BR"));
  }, [view, query]);

  const typesInUse = [...new Set(view.map((v) => v.type))];
  const clock = new Date(now).toLocaleTimeString("pt-BR");

  const map = (
    <FleetMap
      vehicles={view}
      selectedId={selectedId}
      onSelect={setSelectedId}
      center={org.mapCenter}
      zoom={org.mapZoom}
      showLabels={showLabels}
      large={monitor}
      fitTrigger={fitTrigger}
    />
  );

  // ================= MODO MONITOR (telão) =================
  if (monitor) {
    return (
      <div className={`relative h-screen w-screen bg-gray-900 ${cursorHidden ? "cursor-none" : ""}`}>
        {map}

        {/* Cabeçalho: prefeitura, relógio e contadores */}
        <div className="pointer-events-none absolute left-4 right-4 top-4 z-[1000] flex flex-wrap items-start justify-between gap-3">
          <div className="pointer-events-auto rounded-2xl bg-gray-900/85 px-5 py-3 text-white shadow-xl backdrop-blur">
            <div className="flex items-center gap-3">
              {org.logoUrl && (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={org.logoUrl} alt="" className="h-10 w-10 object-contain" />
              )}
              <div>
                <p className="text-xs uppercase tracking-wider text-gray-300">{org.name}</p>
                <p className="text-xl font-semibold">Monitoramento da Frota</p>
              </div>
            </div>
          </div>

          <div className="pointer-events-auto flex items-stretch gap-2">
            {[
              { n: counts.moving, label: "em movimento", cls: "text-green-400" },
              { n: counts.stopped, label: "parados", cls: "text-amber-400" },
              { n: counts.nosignal, label: "sem sinal", cls: counts.nosignal ? "text-red-400" : "text-gray-500" },
              { n: counts.offshift, label: "fora de turno", cls: "text-gray-400" },
            ].map((c) => (
              <div key={c.label} className="rounded-2xl bg-gray-900/85 px-5 py-2 text-center text-white shadow-xl backdrop-blur">
                <p className={`text-3xl font-bold tabular-nums ${c.cls}`}>{c.n}</p>
                <p className="text-xs uppercase tracking-wide text-gray-300">{c.label}</p>
              </div>
            ))}
            <div className="rounded-2xl bg-gray-900/85 px-5 py-2 text-center text-white shadow-xl backdrop-blur">
              <p className="text-3xl font-bold tabular-nums">{clock}</p>
              <p className={`text-xs uppercase tracking-wide ${connected ? "text-green-400" : "text-red-400"}`}>
                {connected ? "● ao vivo" : "● reconectando"}
              </p>
            </div>
          </div>
        </div>

        {/* Lista lateral compacta: todos os veículos visíveis de relance */}
        <div className="absolute bottom-20 right-4 top-32 z-[1000] hidden w-72 overflow-hidden rounded-2xl bg-gray-900/85 text-white shadow-xl backdrop-blur lg:flex lg:flex-col">
          <p className="border-b border-white/10 px-4 py-2 text-xs uppercase tracking-wide text-gray-300">
            Veículos ({view.length})
          </p>
          <ul className="flex-1 overflow-y-auto">
            {filtered.map((v) => (
              <li
                key={v.id}
                className={`flex items-center gap-3 px-4 py-2 ${v.status === "offshift" ? "opacity-50" : ""} ${v.status === "nosignal" ? "bg-red-500/20" : ""}`}
              >
                <VehicleAvatar v={v} size={28} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium">{v.name}</span>
                  <span className="block truncate text-xs text-gray-400">{v.driverName ?? v.plate}</span>
                </span>
                <span className="shrink-0 text-xs tabular-nums">
                  {v.moving ? (
                    <span className="text-green-400">{kmh(v.last?.speed)}</span>
                  ) : v.status === "stopped" ? (
                    <span className="text-amber-400">parado</span>
                  ) : v.status === "nosignal" ? (
                    <span className="font-semibold text-red-400">sem sinal</span>
                  ) : (
                    <span className="text-gray-400">fora de turno</span>
                  )}
                </span>
              </li>
            ))}
          </ul>
        </div>

        {/* Rodapé: legenda + controles */}
        <div className="absolute bottom-4 left-4 right-4 z-[1000] flex flex-wrap items-end justify-between gap-3">
          <div className="flex flex-wrap gap-3 rounded-2xl bg-gray-900/85 px-4 py-2 text-sm text-white shadow-xl backdrop-blur">
            {typesInUse.map((t) => (
              <span key={t} className="flex items-center gap-1.5">
                <span className="flex h-5 w-5 items-center justify-center rounded-full" style={{ background: VEHICLE_TYPE_INFO[t].color }}>
                  <VehicleGlyph type={t} size={12} color="#fff" />
                </span>
                {VEHICLE_TYPE_INFO[t].label.split(" (")[0]}
              </span>
            ))}
            <span className="flex items-center gap-1.5 text-gray-300">
              <span className="h-5 w-5 rounded-full border-[3px] border-red-500" style={{ background: OFFLINE_COLOR }} /> Sem sinal
            </span>
            <span className="flex items-center gap-1.5 text-gray-300">
              <span className="h-5 w-5 rounded-full" style={{ background: OFFLINE_COLOR }} /> Fora de turno
            </span>
          </div>
          <div
            className={`flex gap-2 transition-opacity ${cursorHidden ? "opacity-0" : "opacity-100"}`}
          >
            <button
              onClick={() => setFitTrigger((n) => n + 1)}
              className="rounded-xl bg-gray-900/85 px-4 py-2 text-sm text-white shadow-xl hover:bg-gray-800"
            >
              Enquadrar todos
            </button>
            <button
              onClick={() => setShowLabels((s) => !s)}
              className="rounded-xl bg-gray-900/85 px-4 py-2 text-sm text-white shadow-xl hover:bg-gray-800"
            >
              {showLabels ? "Ocultar nomes" : "Mostrar nomes"}
            </button>
            {!fullscreen && fsSupported && (
              <button
                onClick={() => document.documentElement.requestFullscreen().catch(() => {})}
                className="rounded-xl bg-gray-900/85 px-4 py-2 text-sm text-white shadow-xl hover:bg-gray-800"
              >
                Tela cheia
              </button>
            )}
            <button onClick={exitMonitor} className="rounded-xl bg-white px-4 py-2 text-sm font-medium text-gray-900 shadow-xl hover:bg-gray-100">
              Sair do modo monitor
            </button>
          </div>
        </div>
      </div>
    );
  }

  // ================= MODO NORMAL =================
  return (
    <div className="flex h-screen flex-col md:flex-row">
      <aside className="flex max-h-[45vh] w-full flex-col border-b border-gray-200 bg-white md:max-h-none md:w-80 md:border-b-0 md:border-r">
        <header className="border-b border-gray-200 p-4">
          <div className="mb-3 flex items-center justify-between gap-2 text-sm">
            <span className="min-w-0 truncate text-gray-700">
              {user.name} <span className="text-gray-400">· {ROLE_LABEL[user.role]}</span>
            </span>
            <div className="flex shrink-0 items-center gap-3">
              <a href="/historico" className="text-blue-700 underline hover:text-blue-900">
                Histórico
              </a>
              {user.role === "ADMIN" && (
                <a href="/admin" className="text-blue-700 underline hover:text-blue-900">
                  Administração
                </a>
              )}
              <form action={logout}>
                <button type="submit" className="text-gray-500 underline hover:text-gray-900">
                  Sair
                </button>
              </form>
            </div>
          </div>
          <div className="flex items-center gap-3">
            {org.logoUrl && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={org.logoUrl} alt="" className="h-10 w-10 object-contain" />
            )}
            <div>
              <h1 className="text-lg font-semibold leading-tight text-gray-900">Monitoramento da Frota</h1>
              <p className="text-xs text-gray-500">{org.name}</p>
            </div>
          </div>
          <div className="mt-3 grid grid-cols-4 gap-1.5 text-center">
            <div className="rounded-lg bg-green-50 py-1.5">
              <p className="text-lg font-semibold text-green-700">{counts.moving}</p>
              <p className="text-[11px] text-green-800">em movimento</p>
            </div>
            <div className="rounded-lg bg-amber-50 py-1.5">
              <p className="text-lg font-semibold text-amber-700">{counts.stopped}</p>
              <p className="text-[11px] text-amber-800">parados</p>
            </div>
            <div className={`rounded-lg py-1.5 ${counts.nosignal ? "bg-red-100" : "bg-gray-50"}`}>
              <p className={`text-lg font-semibold ${counts.nosignal ? "text-red-700" : "text-gray-400"}`}>{counts.nosignal}</p>
              <p className={`text-[11px] ${counts.nosignal ? "text-red-800" : "text-gray-500"}`}>sem sinal</p>
            </div>
            <div className="rounded-lg bg-gray-100 py-1.5">
              <p className="text-lg font-semibold text-gray-700">{counts.offshift}</p>
              <p className="text-[11px] text-gray-600">fora de turno</p>
            </div>
          </div>
          <p className={`mt-2 text-xs ${connected ? "text-green-700" : "text-red-600"}`}>
            {connected ? "● Tempo real conectado" : "● Reconectando…"}
          </p>
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar veículo, placa ou motorista"
            className="mt-3 w-full rounded-lg border border-gray-300 px-3 py-1.5 text-sm focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
          />
        </header>
        <ul className="flex-1 overflow-y-auto">
          {filtered.map((v) => (
            <li key={v.id}>
              <button
                onClick={() => setSelectedId(v.id)}
                className={`flex w-full items-center gap-3 border-b border-gray-100 px-4 py-3 text-left hover:bg-gray-50 ${
                  selectedId === v.id ? "bg-blue-50" : ""
                }`}
              >
                <VehicleAvatar v={v} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium text-gray-900">{v.name}</span>
                  <span className="block truncate text-xs text-gray-500">
                    {v.plate}
                    {v.driverName ? ` · ${v.driverName}` : ""}
                  </span>
                  <span className="flex items-center justify-between gap-2">
                    <StatusDot v={v} />
                    <span className="text-xs text-gray-400">
                      {v.lastSeenAt ? timeAgo(v.lastSeenAt, now) : v.last ? timeAgo(v.last.recordedAt, now) : "sem posição ainda"}
                    </span>
                  </span>
                </span>
              </button>
            </li>
          ))}
          {!filtered.length && <li className="px-4 py-6 text-center text-sm text-gray-500">Nenhum veículo encontrado.</li>}
        </ul>
      </aside>
      <main className="relative flex-1">
        {map}
        <div className="absolute right-3 top-3 z-[1000] flex flex-col items-end gap-2">
          <button
            onClick={enterMonitor}
            className="rounded-lg bg-gray-900 px-3 py-2 text-sm font-medium text-white shadow-lg hover:bg-gray-800"
            title="Tela cheia para telão/monitor da central"
          >
            ⛶ Modo monitor
          </button>
          <div className="flex gap-2">
            <button
              onClick={() => {
                setSelectedId(null);
                setFitTrigger((n) => n + 1);
              }}
              className="rounded-lg bg-white px-3 py-2 text-sm text-gray-800 shadow-lg hover:bg-gray-50"
            >
              Enquadrar todos
            </button>
            <button
              onClick={() => setShowLabels((s) => !s)}
              className="rounded-lg bg-white px-3 py-2 text-sm text-gray-800 shadow-lg hover:bg-gray-50"
            >
              {showLabels ? "Ocultar nomes" : "Mostrar nomes"}
            </button>
          </div>
        </div>
      </main>
    </div>
  );
}
