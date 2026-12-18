// Placa brasileira: antiga (ABC1234) ou Mercosul (ABC1D23). Aceita hífen e minúsculas.
const PLATE_RE = /^[A-Z]{3}\d[A-Z0-9]\d{2}$/;

export const normalizePlate = (s: string) => s.toUpperCase().replace(/[^A-Z0-9]/g, "");
export const isValidPlate = (s: string) => PLATE_RE.test(normalizePlate(s));
