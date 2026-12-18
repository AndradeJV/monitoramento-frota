// Rastreamento em segundo plano + fila offline.
// IMPORTANTE: este módulo precisa ser importado no topo do index.ts, porque o
// TaskManager.defineTask tem que existir quando o SO acorda o app em background.
import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Location from "expo-location";
import * as TaskManager from "expo-task-manager";

export const LOCATION_TASK = "frota-location-task";

const KEY_CONFIG = "frota:config";
const KEY_QUEUE = "frota:queue";
const KEY_LAST_SYNC = "frota:lastSync";
const KEY_LAST_POINT = "frota:lastPoint";
const KEY_PENDING_SHIFT = "frota:pendingShift";
const MAX_QUEUE = 5000; // ~40h de pontos a cada 30s parado / várias horas em movimento
const BATCH_SIZE = 200;

// Quando registrar um ponto: andou 20 m (e passou 5 s) ou passaram 30 s.
// Os 30 s servem de "estou vivo": o painel sabe que o celular está respondendo
// mesmo com o veículo parado. Sem contato por 3 min → painel mostra "sem sinal".
const MIN_MOVE_M = 20;
const MIN_MOVE_INTERVAL_MS = 5_000;
const HEARTBEAT_MS = 30_000;

export type Config = { serverUrl: string; token: string; vehicleName?: string; plate?: string };

type QueuedPoint = {
  lat: number;
  lng: number;
  speed: number | null;
  heading: number | null;
  accuracy: number | null;
  timestamp: number;
};

// ---------- config ----------

export async function getConfig(): Promise<Config | null> {
  const raw = await AsyncStorage.getItem(KEY_CONFIG);
  return raw ? JSON.parse(raw) : null;
}

export async function saveConfig(c: Config) {
  await AsyncStorage.setItem(KEY_CONFIG, JSON.stringify({ ...c, serverUrl: c.serverUrl.replace(/\/+$/, "") }));
}

// Troca o código de pareamento (QR ou digitado) pelo token do veículo.
export async function pairDevice(
  serverUrl: string,
  code: string,
): Promise<{ ok: true; config: Config } | { ok: false; error: string }> {
  const base = serverUrl.trim().replace(/\/+$/, "");
  try {
    const res = await fetch(`${base}/api/pair`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ code: code.trim() }),
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok || !body.token) return { ok: false, error: body.error ?? `Servidor respondeu ${res.status}.` };

    const config: Config = {
      serverUrl: base,
      token: body.token,
      vehicleName: body.vehicle?.name,
      plate: body.vehicle?.plate,
    };
    await AsyncStorage.removeItem(KEY_QUEUE); // fila antiga era de outro veículo
    await saveConfig(config);
    return { ok: true, config };
  } catch {
    return { ok: false, error: "Não foi possível falar com o servidor. Confira o endereço e a conexão." };
  }
}

// Lê frotamotorista://pair?server=...&code=... (sem depender de URLSearchParams,
// que é incompleto em algumas versões do React Native).
export function parsePairingUrl(url: string): { server: string; code: string } | null {
  const m = url.match(/^frotamotorista:\/\/pair\?(.*)$/i);
  if (!m) return null;
  const params: Record<string, string> = {};
  for (const part of m[1].split("&")) {
    const [k, v = ""] = part.split("=");
    params[decodeURIComponent(k)] = decodeURIComponent(v.replace(/\+/g, " "));
  }
  if (!/^https?:\/\/.+/.test(params.server ?? "") || !params.code) return null;
  return { server: params.server, code: params.code };
}

export async function clearConfig() {
  await AsyncStorage.multiRemove([KEY_CONFIG, KEY_QUEUE, KEY_LAST_SYNC, KEY_CONSENT, KEY_LAST_POINT, KEY_PENDING_SHIFT]);
}

// ---------- aviso de privacidade (LGPD) ----------
const KEY_CONSENT = "frota:consent";
const CONSENT_VERSION = "1"; // mudar o texto do aviso → incrementar para pedir de novo

export async function hasConsent() {
  return (await AsyncStorage.getItem(KEY_CONSENT)) === CONSENT_VERSION;
}

export async function giveConsent() {
  await AsyncStorage.setItem(KEY_CONSENT, CONSENT_VERSION);
}

// ---------- fila ----------

async function readQueue(): Promise<QueuedPoint[]> {
  const raw = await AsyncStorage.getItem(KEY_QUEUE);
  return raw ? JSON.parse(raw) : [];
}

async function enqueue(points: QueuedPoint[]) {
  const q = (await readQueue()).concat(points);
  await AsyncStorage.setItem(KEY_QUEUE, JSON.stringify(q.slice(-MAX_QUEUE)));
}

export async function queueSize() {
  return (await readQueue()).length;
}

export async function lastSync(): Promise<number | null> {
  const v = await AsyncStorage.getItem(KEY_LAST_SYNC);
  return v ? Number(v) : null;
}

let flushing = false;

// Envia a fila em lotes. Se falhar (sem rede), mantém para a próxima tentativa.
export async function flush(): Promise<{ sent: number; error?: string }> {
  if (flushing) return { sent: 0 };
  flushing = true;
  let sent = 0;
  try {
    const cfg = await getConfig();
    if (!cfg) return { sent, error: "não configurado" };

    // Aviso de início/fim de turno que ficou pendente (estava sem sinal)
    const pendingShift = await AsyncStorage.getItem(KEY_PENDING_SHIFT);
    if (pendingShift) {
      const r = await postShift(cfg, pendingShift as "start" | "end");
      if (r) await AsyncStorage.removeItem(KEY_PENDING_SHIFT);
    }

    while (true) {
      const q = await readQueue();
      if (!q.length) break;
      const batch = q.slice(0, BATCH_SIZE);

      const res = await fetch(`${cfg.serverUrl}/api/positions`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${cfg.token}` },
        body: JSON.stringify({ positions: batch }),
      });
      if (res.status === 401) return { sent, error: "token inválido" };
      if (!res.ok) return { sent, error: `servidor respondeu ${res.status}` };

      // remove só o que foi enviado (novos pontos podem ter entrado nesse meio-tempo)
      const current = await readQueue();
      await AsyncStorage.setItem(KEY_QUEUE, JSON.stringify(current.slice(batch.length)));
      await AsyncStorage.setItem(KEY_LAST_SYNC, String(Date.now()));
      sent += batch.length;
    }
    return { sent };
  } catch (e) {
    return { sent, error: e instanceof Error ? e.message : "erro de rede" };
  } finally {
    flushing = false;
  }
}

// ---------- task em background ----------

function distanceM(a: { lat: number; lng: number }, b: { lat: number; lng: number }) {
  const r = (d: number) => (d * Math.PI) / 180;
  const h =
    Math.sin(r(b.lat - a.lat) / 2) ** 2 +
    Math.cos(r(a.lat)) * Math.cos(r(b.lat)) * Math.sin(r(b.lng - a.lng) / 2) ** 2;
  return 2 * 6371000 * Math.asin(Math.sqrt(h));
}

TaskManager.defineTask<{ locations: Location.LocationObject[] }>(LOCATION_TASK, async ({ data, error }) => {
  if (error || !data?.locations?.length) return;

  // O GPS entrega atualizações com frequência (inclusive parado); aqui filtramos
  // para registrar só o que importa e economizar bateria/dados.
  const raw = await AsyncStorage.getItem(KEY_LAST_POINT);
  let last: QueuedPoint | null = raw ? JSON.parse(raw) : null;
  const keep: QueuedPoint[] = [];
  for (const l of data.locations) {
    const p: QueuedPoint = {
      lat: l.coords.latitude,
      lng: l.coords.longitude,
      speed: l.coords.speed != null && l.coords.speed >= 0 ? l.coords.speed : null,
      heading: l.coords.heading != null && l.coords.heading >= 0 ? l.coords.heading : null,
      accuracy: l.coords.accuracy ?? null,
      timestamp: l.timestamp,
    };
    const dt = last ? p.timestamp - last.timestamp : Infinity;
    const moved = last ? distanceM(last, p) : Infinity;
    if (dt >= HEARTBEAT_MS || (moved >= MIN_MOVE_M && dt >= MIN_MOVE_INTERVAL_MS)) {
      keep.push(p);
      last = p;
    }
  }
  if (!keep.length) return;
  await AsyncStorage.setItem(KEY_LAST_POINT, JSON.stringify(last));
  await enqueue(keep);
  await flush();
});

// ---------- aviso de turno ao servidor ----------

async function postShift(cfg: Config, action: "start" | "end") {
  try {
    const res = await fetch(`${cfg.serverUrl}/api/shift`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${cfg.token}` },
      body: JSON.stringify({ action }),
    });
    return res.ok;
  } catch {
    return false;
  }
}

async function notifyShift(action: "start" | "end") {
  const cfg = await getConfig();
  if (!cfg) return;
  const ok = await postShift(cfg, action);
  if (ok) await AsyncStorage.removeItem(KEY_PENDING_SHIFT);
  else await AsyncStorage.setItem(KEY_PENDING_SHIFT, action); // tenta de novo no próximo envio
}

// ---------- turno ----------

export type StartResult = { ok: true } | { ok: false; reason: "foreground" | "background" };

export async function startShift(): Promise<StartResult> {
  const fg = await Location.requestForegroundPermissionsAsync();
  if (fg.status !== "granted") return { ok: false, reason: "foreground" };

  const bg = await Location.requestBackgroundPermissionsAsync();
  if (bg.status !== "granted") return { ok: false, reason: "background" };

  // Sempre reinicia: garante que as opções atuais valem (ex.: após atualizar o app).
  if (await Location.hasStartedLocationUpdatesAsync(LOCATION_TASK)) {
    await Location.stopLocationUpdatesAsync(LOCATION_TASK);
  }
  await AsyncStorage.removeItem(KEY_LAST_POINT);
  {
    await Location.startLocationUpdatesAsync(LOCATION_TASK, {
      accuracy: Location.Accuracy.High,
      timeInterval: 10_000, // Android: atualização a cada 10s (o app filtra)
      distanceInterval: 0, // entrega mesmo parado → permite o "estou vivo"
      pausesUpdatesAutomatically: false,
      activityType: Location.ActivityType.AutomotiveNavigation,
      showsBackgroundLocationIndicator: true,
      foregroundService: {
        notificationTitle: "Turno em andamento",
        notificationBody: "A localização do veículo está sendo compartilhada com a central.",
        notificationColor: "#1D4ED8",
      },
    });
  }
  await notifyShift("start");
  return { ok: true };
}

export async function stopShift() {
  if (await Location.hasStartedLocationUpdatesAsync(LOCATION_TASK)) {
    await Location.stopLocationUpdatesAsync(LOCATION_TASK);
  }
  await flush();
  await notifyShift("end");
}

export async function isOnShift() {
  return Location.hasStartedLocationUpdatesAsync(LOCATION_TASK);
}
