import { randomBytes, scrypt, timingSafeEqual } from "node:crypto";

// Hash de senha com scrypt (nativo do Node, sem dependência externa).
// Formato salvo: scrypt$<salt hex>$<hash hex>

const KEYLEN = 64;

function scryptAsync(password: string, salt: Buffer): Promise<Buffer> {
  return new Promise((resolve, reject) =>
    scrypt(password, salt, KEYLEN, { N: 16384, r: 8, p: 1 }, (err, key) => (err ? reject(err) : resolve(key))),
  );
}

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  const hash = await scryptAsync(password, salt);
  return `scrypt$${salt.toString("hex")}$${hash.toString("hex")}`;
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const [algo, saltHex, hashHex] = stored.split("$");
  if (algo !== "scrypt" || !saltHex || !hashHex) return false;
  const expected = Buffer.from(hashHex, "hex");
  const actual = await scryptAsync(password, Buffer.from(saltHex, "hex"));
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

// Hash fixo usado quando o e-mail não existe, para o tempo de resposta não
// revelar se um e-mail está cadastrado.
export const DUMMY_HASH =
  "scrypt$00000000000000000000000000000000$" + "0".repeat(KEYLEN * 2);

export const MIN_PASSWORD_LENGTH = 10;
