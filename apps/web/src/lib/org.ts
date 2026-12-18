// Configuração do município desta instalação. Cada prefeitura tem o seu
// servidor; tudo que muda de uma cidade para outra fica aqui, vindo do .env.

export type OrgConfig = {
  name: string; // ex.: "Prefeitura Municipal de Exemplo"
  city: string; // ex.: "Exemplo/SP"
  shortName: string; // usado em títulos curtos
  mapCenter: [number, number];
  mapZoom: number;
  logoUrl: string | null; // ex.: "/logo.png" (arquivo em public/)
  privacyContact: string | null; // e-mail do encarregado de dados (DPO)
};

function parseCenter(raw: string | undefined): [number, number] {
  const [lat, lng] = (raw ?? "").split(",").map((s) => Number(s.trim()));
  if (Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180) return [lat, lng];
  return [-23.5505, -46.6333]; // padrão de demonstração (centro de São Paulo)
}

export function getOrg(): OrgConfig {
  const city = process.env.ORG_CITY || "Demonstração";
  return {
    name: process.env.ORG_NAME || "Prefeitura Municipal — Demonstração",
    city,
    shortName: process.env.ORG_SHORT_NAME || city.split("/")[0],
    mapCenter: parseCenter(process.env.MAP_CENTER),
    mapZoom: Number(process.env.MAP_ZOOM) || 13,
    logoUrl: process.env.ORG_LOGO_URL || null,
    privacyContact: process.env.ORG_PRIVACY_CONTACT || null,
  };
}
