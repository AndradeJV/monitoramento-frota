// Tipos de veículo da frota municipal: rótulo e cor no mapa.
// (Os ícones ficam em components/VehicleIcon.tsx, só no navegador.)

export const VEHICLE_TYPES = [
  "CARRO",
  "AMBULANCIA",
  "VIATURA",
  "CAMINHAO",
  "ONIBUS",
  "VAN",
  "MOTO",
  "MAQUINA",
] as const;

export type VehicleTypeKey = (typeof VEHICLE_TYPES)[number];

export const VEHICLE_TYPE_INFO: Record<VehicleTypeKey, { label: string; color: string }> = {
  CARRO: { label: "Carro", color: "#2563eb" },
  AMBULANCIA: { label: "Ambulância", color: "#dc2626" },
  VIATURA: { label: "Viatura (Guarda/Fiscalização)", color: "#1e3a8a" },
  CAMINHAO: { label: "Caminhão", color: "#ea580c" },
  ONIBUS: { label: "Ônibus", color: "#ca8a04" },
  VAN: { label: "Van", color: "#7c3aed" },
  MOTO: { label: "Moto", color: "#0d9488" },
  MAQUINA: { label: "Máquina (trator, retro)", color: "#65a30d" },
};

export const OFFLINE_COLOR = "#9ca3af";
