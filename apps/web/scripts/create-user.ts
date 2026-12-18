// Cria (ou redefine a senha de) um usuário do painel.
// Uso:
//   npm run user:create -- <email> "<Nome>" [--admin] [--senha <senha>]
// Sem --senha, gera uma senha forte e mostra uma única vez.
import { PrismaClient } from "@prisma/client";
import { randomBytes } from "node:crypto";
import { hashPassword, MIN_PASSWORD_LENGTH } from "../src/lib/password";

const positional: string[] = [];
let admin = false;
let senha: string | undefined;
const argv = process.argv.slice(2);
for (let i = 0; i < argv.length; i++) {
  if (argv[i] === "--admin") admin = true;
  else if (argv[i] === "--senha") senha = argv[++i] ?? "";
  else positional.push(argv[i]);
}
const [email, name] = positional;

if (!email || !name || !email.includes("@")) {
  console.error('Uso: npm run user:create -- <email> "<Nome>" [--admin] [--senha <senha>]');
  process.exit(1);
}
if (senha !== undefined && senha.length < MIN_PASSWORD_LENGTH) {
  console.error(`A senha precisa ter pelo menos ${MIN_PASSWORD_LENGTH} caracteres.`);
  process.exit(1);
}

const prisma = new PrismaClient();

async function main() {
  const password = senha ?? randomBytes(12).toString("base64url");
  const passwordHash = await hashPassword(password);
  const role = admin ? "ADMIN" : "OPERATOR";
  const normalized = email.trim().toLowerCase();

  const existing = await prisma.user.findUnique({ where: { email: normalized } });
  const user = await prisma.user.upsert({
    where: { email: normalized },
    update: { name, passwordHash, role, active: true },
    create: { email: normalized, name, passwordHash, role },
  });
  // Redefinir senha derruba as sessões abertas desse usuário.
  if (existing) await prisma.session.deleteMany({ where: { userId: user.id } });

  console.log(`${existing ? "Atualizado" : "Criado"}: ${user.email} (${role === "ADMIN" ? "Administrador" : "Operador"})`);
  if (!senha) console.log(`Senha gerada: ${password}\n(anote agora — ela não fica salva em texto)`);
}

main().finally(() => prisma.$disconnect());
